import { createServer } from "node:http";
import { fork } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const listen = async (server) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
};
if (process.argv[2] === "worker") {
  const { default: handler } = await import("../api/[operation].ts");
  const service = createServer(handler);
  process.send(await listen(service));
  process.on("disconnect", () => service.close());
} else {
  const password = randomBytes(18).toString("hex"),
    secret = randomBytes(18).toString("hex");
  let row = { revision: 0, payload: null },
    conflicts = 0;
  const db = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    assert.equal(req.headers.apikey, secret);
    assert.equal(url.pathname, "/rest/v1/c2_state");
    assert.equal(url.searchParams.get("id"), "eq.1");
    if (req.method === "GET") return res.end(JSON.stringify([row]));
    assert.equal(req.method, "PATCH");
    let body = "";
    for await (const c of req) body += c;
    await new Promise((resolve) => setTimeout(resolve, 40));
    if (url.searchParams.get("revision") !== "eq." + row.revision) {
      conflicts++;
      return res.end("[]");
    }
    row = JSON.parse(body);
    res.end(JSON.stringify([{ revision: row.revision }]));
  });
  const uri = process.env.C2_MONGO_TEST_URI || "";
  const dbName = "c2_test_" + randomBytes(8).toString("hex");
  const mongo = uri ? new (await import("mongodb")).MongoClient(uri) : null;
  const readRow = async () =>
    mongo ? mongo.db(dbName).collection("c2_state").findOne({}) : row;
  const origin = await listen(db);
  const workers = [];
  async function worker() {
    const child = fork(new URL(import.meta.url), ["worker"], {
      env: {
        ...process.env,
        VERCEL: "1",
        C2_TEST: "1",
        MONGODB_URI: uri,
        MONGODB_DB: dbName,
        C2_DEMO_PASSWORD: password,
        SUPABASE_SECRET_KEY: mongo ? "" : secret,
        SUPABASE_URL: mongo ? "" : origin,
      },
      windowsHide: true,
    });
    workers.push(child);
    return (
      await once(child, "message", { signal: AbortSignal.timeout(12000) })
    )[0];
  }
  try {
    const [a, b] = await Promise.all([worker(), worker()]);
    async function request(base, path, cookie = "", data, status = 200) {
      const response = await fetch(base + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "X-C2": "1",
          Cookie: cookie,
          Origin: base,
        },
        body: data ? JSON.stringify(data) : undefined,
      });
      assert.equal(response.status, status, path);
      return {
        value: await response.json(),
        cookie: response.headers.get("set-cookie")?.split(";")[0],
      };
    }
    assert.equal((await request(a, "health")).value.ok, true);
    const op = (await request(a, "login", "", { user: "cuong", password }))
      .cookie;
    const lead = (await request(b, "login", "", { user: "thanh", password }))
      .cookie;
    assert.equal((await request(b, "session", op)).value.user, "cuong");
    await request(
      a,
      "action",
      lead,
      { action: "simulate", fields: { code: "A", scenario: "pair" } },
      403,
    );
    await request(a, "action", op, { action: "escalate" }, 403);
    await request(
      a,
      "action",
      op,
      {
        action: "create",
        fields: { station: "03", description: "test", alarmId: "stale" },
      },
      409,
    );
    const rev = (await readRow()).revision;
    await request(a, "session", op);
    assert.equal((await readRow()).revision, rev);
    const ack = (station) => ({ action: "ack", fields: { station } });
    await Promise.all([
      request(a, "action", op, ack("03")),
      request(b, "action", op, ack("05")),
    ]);
    if (!mongo) assert.ok(conflicts > 0);
    assert.deepEqual((await request(a, "overview")).value.acknowledged.sort(), [
      "03",
      "05",
    ]);
    const sent = await request(a, "action", op, {
      action: "request",
      recipient: "thanh",
      fields: { reason: "Kiểm tra", station: "03", pump: "01" },
    });
    const approve = {
      action: "approve",
      fields: { request: sent.value.fields.reqId },
    };
    await request(b, "action", op, approve, 403);
    await request(b, "action", lead, approve);
    const c = await worker();
    assert.equal(
      (await request(c, "session", op)).value.inbox.request,
      "approved",
    );
    assert.ok(!JSON.stringify(await readRow()).includes(op.split("=")[1]));
    await request(b, "logout", op, {});
    assert.equal((await request(a, "session", op)).value, null);
    console.log(
      "PASS: cold start, sessions, role checks, concurrent updates, approval, logout.",
      mongo ? "MongoDB" : "Mock PostgREST",
    );
  } finally {
    for (const child of workers) child.kill();
    db.close();
    if (mongo) {
      try {
        await mongo.db(dbName).dropDatabase();
      } finally {
        await mongo.close();
      }
    }
  }
}
