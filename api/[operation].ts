import { demoDatabase, demoShift } from "../server/store/demo.ts";
import { mongoState } from "../server/store/mongo.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { api, type CloudContext } from "../server/auth.ts";
import { Ledger } from "../server/store/ledger.ts";
import type { Profile } from "../src/access.ts";
import { isDeepStrictEqual } from "node:util";

type State = {
  ledger: ReturnType<Ledger["snapshot"]>;
  sessions: [string, Profile, ReturnType<Ledger["selection"]>][];
  failures: [string, { count: number; until: number }][];
};
type Row = { revision: number; payload: State | null };

async function database(revision?: number, payload?: State): Promise<Row[]> {
  if (process.env.MONGODB_URI) return mongoState<State>(revision, payload);
  const secret = process.env.SUPABASE_SECRET_KEY!;
  const headers: Record<string, string> = {
    apikey: secret,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  if (secret.startsWith("eyJ")) headers.Authorization = "Bearer " + secret;
  const url = new URL("/rest/v1/c2_state", process.env.SUPABASE_URL);
  url.searchParams.set("id", "eq.1");
  if (revision !== undefined)
    url.searchParams.set("revision", "eq." + revision);
  url.searchParams.set(
    "select",
    revision === undefined ? "revision,payload" : "revision",
  );
  const response = await fetch(url, {
    headers,
    method: revision === undefined ? "GET" : "PATCH",
    body:
      revision === undefined
        ? undefined
        : JSON.stringify({ revision: revision + 1, payload }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5500),
  });
  if (!response.ok) throw Error("Supabase " + response.status);
  return response.json();
}
async function parseBody(req: IncomingMessage & { body?: unknown }) {
  if (req.method !== "POST") return undefined;
  let body = req.body;
  if (body === undefined) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 10000) throw Error("Size");
      chunks.push(Buffer.from(chunk));
    }
    body = Buffer.concat(chunks);
  }
  if (Buffer.isBuffer(body)) body = body.toString("utf8");
  if (typeof body === "string") body = JSON.parse(body);
  if (!body || Buffer.byteLength(JSON.stringify(body)) > 10000)
    throw Error("Size");
  return body;
}
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const fail = (status: number, message: string) => {
    res.statusCode = status;
    res.end(JSON.stringify(message));
  };
  req.url = req.url?.split("?")[0];
  if (
    !/^\/api\/(action|session|login|logout|overview|health)$/.test(
      req.url || "",
    )
  )
    return fail(404, "Not found");
  const pass = process.env.C2_DEMO_PASSWORD || "";
  const badPassword = (p: string) => p.trim().length < 12 || p.length > 128;
  if (
    (!process.env.MONGODB_URI &&
      (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)) ||
    badPassword(pass) ||
    Object.entries(process.env).some(
      ([k, v]) => k.startsWith("C2_PASSWORD_") && v && badPassword(v),
    )
  )
    return fail(503, "Kiểm tra cấu hình Vercel.");
  let body: unknown;
  try {
    body = await parseBody(req);
  } catch {
    return fail(400, "Dữ liệu không hợp lệ.");
  }
  try {
    for (let retry = 0; retry < 5; retry++) {
      const [row] = await database();
      if (!row) throw Error("Missing c2_state");
      if (req.url === "/api/health") {
        res.end('{"ok":true}');
        return;
      }
      // Only initialize the dedicated demo database, under the same revision check as normal writes.
      if (
        process.env.MONGODB_URI &&
        process.env.MONGODB_DB === demoDatabase &&
        row.revision === 0 &&
        row.payload === null
      ) {
        await database(0, demoShift());
        continue;
      }
      const prior = row.payload;
      const shift = Ledger.restore(
        prior ? structuredClone(prior.ledger) : undefined,
      );
      if (process.env.MONGODB_URI && process.env.MONGODB_DB === demoDatabase)
        shift.enableFixedDemo();
      const state: CloudContext = {
        shift,
        sessions: new Map(),
        failures: new Map(prior?.failures),
        body,
      };
      for (const [id, p, selection] of prior?.sessions ?? []) {
        if (p.expires <= Date.now()) continue;
        state.sessions.set(id, p);
        shift.restoreSelection(p, selection);
      }
      for (const [k, v] of state.failures)
        if (v.until <= Date.now()) state.failures.delete(k);
      // Buffer the response, including Set-Cookie, until the compare-and-swap succeeds.
      const headers = new Map<string, string>();
      let output = "",
        status = 200;
      const buffer = {
        statusCode: 200,
        setHeader: (k: string, v: string) => headers.set(k, v),
        end: (data: string) => {
          output = data;
          status = buffer.statusCode;
        },
      };
      await api(
        req,
        buffer as unknown as ServerResponse,
        () => {
          throw Error("Unknown endpoint");
        },
        state,
      );
      const next: State = {
        ledger: shift.snapshot(),
        sessions: Array.from(state.sessions, ([id, p]) => [
          id,
          p,
          shift.selection(p),
        ]),
        failures: Array.from(state.failures),
      };
      if (
        !isDeepStrictEqual(prior, JSON.parse(JSON.stringify(next))) &&
        !(await database(row.revision, next)).length
      )
        continue;
      for (const [k, v] of headers) res.setHeader(k, v);
      res.statusCode = status;
      res.end(output);
      return;
    }
    fail(409, "Ca vừa thay đổi. Kiểm tra lại hồ sơ.");
  } catch (e) {
    console.error("C2 storage:", e instanceof Error ? e.name : "unavailable");
    // Only log driver error codes. Never include URIs or credentials.
    if (e instanceof Error && "reason" in e) {
      const reason = e.reason as {
        servers?: Map<string, { error?: NodeJS.ErrnoException }>;
      };
      for (const server of reason?.servers?.values() ?? []) {
        const err = server.error;
        console.error(
          "C2 connection",
          err?.name,
          err?.code,
          (err?.cause as NodeJS.ErrnoException | undefined)?.code,
        );
      }
    }
    fail(503, "Chưa kết nối được dữ liệu ca trực.");
  }
}
