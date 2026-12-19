import { localLedger, type Ledger } from "./store/ledger.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import { allowed, type Profile, type Role } from "../src/access.ts";
const accounts = new Map<
  string,
  { role: Role; name: string; salt: Buffer; hash: Buffer }
>();
function seed(user: string, name: string, role: Role) {
  const salt = randomBytes(16);
  const password =
    process.env["C2_PASSWORD_" + user.toUpperCase()] ||
    process.env.C2_DEMO_PASSWORD ||
    "demo";
  if (
    process.env.RENDER === "true" &&
    !process.argv.includes("build") &&
    (password.trim().length < 12 || password.length > 128)
  )
    throw Error("Invalid demo credentials for " + user);
  accounts.set(user, {
    name,
    role,
    salt,
    hash: scryptSync(password, salt, 32),
  });
}
seed("cuong", "Cường", "operator");
seed("an", "An", "operator");
seed("van", "Vân", "operator");
seed("thanh", "Thành", "lead");
seed("ha", "Hà", "lead");
seed("bao", "Bảo", "engineer");
seed("minh", "Minh", "maintenance");
seed("lan", "Lan", "maintenance");
seed("dung", "Dung", "manager");
const credentials = z.object({
  user: z.string().trim().toLowerCase().max(32),
  password: z.string().min(1).max(128),
});
const command = z.object({
  action: z.string().max(32),
  fields: z.record(z.string(), z.string().max(1200)).optional(),
  recipient: z.string().max(32).optional(),
});
const localSessions = new Map<string, Profile>();
const localFailures = new Map<string, { until: number; count: number }>();
const ttl = 8 * 3600000;
// One simulated shift shared by all demo accounts.

export type CloudContext = {
  shift: Ledger;
  sessions: typeof localSessions;
  failures: typeof localFailures;
  body: unknown;
};
export async function api(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
  cloud?: CloudContext,
) {
  const { shift, sessions, failures } = cloud ?? {
    shift: localLedger(),
    sessions: localSessions,
    failures: localFailures,
  };
  const keyOf = (token: string) =>
    cloud ? createHash("sha256").update(token).digest("hex") : token;
  if (!req.url?.startsWith("/api/")) return next();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  function send(code: number, body: unknown) {
    res.statusCode = code;
    res.end(JSON.stringify(body));
  }
  const token =
    req.headers.cookie?.match(
      /(?:^|;\s*)c2_session=([a-f0-9]{64})(?:;|$)/,
    )?.[1] || "";
  for (const [k, v] of sessions)
    if (v.expires <= Date.now()) sessions.delete(k);
  const profile = sessions.get(keyOf(token));
  if (req.method === "GET" && req.url === "/api/overview")
    return send(200, shift.overview());
  if (req.method === "GET" && req.url === "/api/session")
    return send(
      200,
      profile ? { ...profile, inbox: shift.inbox(profile) } : null,
    );
  if (
    profile &&
    req.headers["x-user"] &&
    req.headers["x-user"] !== profile.user &&
    req.url !== "/api/login"
  )
    return send(401, null);
  if (
    req.method !== "POST" ||
    req.headers["x-c2"] !== "1" ||
    (req.headers.origin &&
      !["http://" + req.headers.host, "https://" + req.headers.host].includes(
        req.headers.origin,
      ))
  )
    return send(403, null);
  function cookie(value: string) {
    res.setHeader(
      "Set-Cookie",
      "c2_session=" +
        value +
        "; HttpOnly; Path=/; SameSite=Strict; Max-Age=" +
        (value ? ttl / 1000 : 0) +
        (cloud ||
        process.env.RENDER === "true" ||
        req.headers.origin?.startsWith("https://")
          ? "; Secure"
          : ""),
    );
  }
  if (req.url === "/api/logout") {
    sessions.delete(keyOf(token));
    cookie("");
    return send(200, null);
  }
  try {
    let raw = "";
    if (!cloud)
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 10000) return send(413, null);
      }
    const body = cloud ? cloud.body : JSON.parse(raw);
    if (req.url === "/api/login") {
      const { user, password } = credentials.parse(body);
      const account = accounts.get(user);
      const throttleKey = account ? user : "unknown";
      const now = Date.now();
      const attempts = failures.get(throttleKey);
      if (
        (cloud || process.env.RENDER === "true") &&
        attempts &&
        attempts.until > now &&
        attempts.count >= 10
      ) {
        res.setHeader("Retry-After", Math.ceil((attempts.until - now) / 1000));
        return send(429, null);
      }
      const hash = scryptSync(password, account?.salt ?? Buffer.alloc(16), 32);
      if (!account || !timingSafeEqual(hash, account.hash)) {
        if (cloud || process.env.RENDER === "true")
          failures.set(
            throttleKey,
            attempts && attempts.until > now
              ? { ...attempts, count: attempts.count + 1 }
              : { count: 1, until: now + 60000 },
          );
        return send(401, null);
      }
      failures.delete(throttleKey);
      sessions.delete(keyOf(token));
      const key = randomBytes(32).toString("hex");
      const value = {
        user,
        name: account.name,
        role: account.role,
        expires: Date.now() + ttl,
      };
      sessions.set(keyOf(key), value);
      cookie(key);
      return send(200, { ...value, inbox: shift.inbox(value) });
    }
    if (
      !profile ||
      sessions.get(keyOf(token)) !== profile ||
      profile.expires <= Date.now()
    )
      return send(401, null);
    if (req.url !== "/api/action") return send(404, null);
    const { action, fields, recipient: to } = command.parse(body);
    if (action === "simulate") {
      if (
        cloud ||
        profile.role !== "lead" ||
        !process.env.C2_SIMULATION ||
        process.env.C2_TEST !== "1"
      )
        return send(403, null);
      const reason = shift.simulate(profile, fields || {});
      return reason ? send(409, reason) : send(200, shift.inbox(profile));
    }
    if (!allowed(profile.role, action)) return send(403, null);
    if (["request", "inspect", "assign", "handover"].includes(action) && !to)
      return send(409, "Chọn người tiếp nhận.");
    if (
      (["approve", "reject", "confirm"].includes(action) && !fields?.request) ||
      (["inspect", "conclude"].includes(action) && !fields?.review) ||
      (["receive", "withdraw"].includes(action) && !fields?.handover) ||
      ([
        "takeCase",
        "escalate",
        "assign",
        "update",
        "finish",
        "verify",
        "reassign",
      ].includes(action) &&
        (!fields?.ticket || !fields.revision)) ||
      (["request", "restart"].includes(action) &&
        (!fields?.station || !fields.pump)) ||
      (action === "ack" && !fields?.station)
    )
      return send(409, "Thiếu mã hồ sơ hoặc thiết bị. Vui lòng mở lại.");
    const reason = shift.apply(
      profile,
      action,
      to || "",
      fields || {},
      process.env.VITE_MOCK_PLC,
    );
    if (reason) return send(409, reason);
    return send(200, shift.inbox(profile));
  } catch {
    return send(400, null);
  }
}
