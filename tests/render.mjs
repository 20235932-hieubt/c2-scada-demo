import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { strict as assert } from "node:assert";
import { chromium } from "@playwright/test";

const dir = await mkdtemp(join(tmpdir(), "c2-render-"));
const password = randomBytes(24).toString("hex");
const reserve = createServer().listen(0, "127.0.0.1");
await once(reserve, "listening");
const port = String(reserve.address().port);
await new Promise((resolve) => reserve.close(resolve));
const origin = "http://127.0.0.1:" + port;
let server, browser;
async function boot() {
  server = spawn(process.execPath, ["server/render.ts"], {
    env: {
      ...process.env,
      C2_DATA_DIR: dir,
      C2_TEST: "0",
      C2_DEMO_PASSWORD: password,
      C2_PASSWORD_CUONG: password + "1",
      RENDER: "false",
      PORT: port,
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Startup timed out")),
      15000,
    );
    server.once("exit", () => {
      clearTimeout(timer);
      reject(Error("Server stopped"));
    });
    server.stdout.once("data", () => {
      clearTimeout(timer);
      resolve();
    });
  });
  assert.equal((await fetch(origin + "/healthz")).status, 200);
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode) return;
  const ended = once(server, "exit");
  server.kill();
  await ended;
}
try {
  await boot();
  for (const path of [
    "/.env",
    "/src/access.ts",
    "/.c2/operations.json",
    "/server/auth.ts",
  ]) {
    assert.equal((await fetch(origin + path)).status, 404);
  }
  assert.equal((await fetch(origin + "/api/unknown")).status, 403);
  const login = (pw) =>
    fetch(origin + "/api/login", {
      method: "POST",
      headers: {
        "X-C2": "1",
        "Content-Type": "application/json",
        Origin: origin,
      },
      body: JSON.stringify({ user: "cuong", password: pw }),
    });
  assert.equal((await login("demo")).status, 401);
  assert.equal((await login(password)).status, 401);
  const result = await login(password + "1");
  assert.equal(result.status, 200);
  const cookie = result.headers.get("set-cookie").split(";")[0];
  const action = await fetch(origin + "/api/action", {
    method: "POST",
    headers: {
      "X-C2": "1",
      "Content-Type": "application/json",
      Origin: origin,
      Cookie: cookie,
    },
    body: JSON.stringify({ action: "ack", fields: { station: "05" } }),
  });
  assert.equal(action.status, 200);
  await stop();
  await boot();
  assert.equal(
    await (
      await fetch(origin + "/api/session", { headers: { Cookie: cookie } })
    ).json(),
    null,
  );
  assert.deepEqual(
    (await (await fetch(origin + "/api/overview")).json()).acknowledged,
    ["05"],
  );
  browser = await chromium.launch({ channel: process.env.CHANNEL || "msedge" });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto(origin + "/#/dual");
  await p
    .getByText("Mở hai màn hình", { exact: true })
    .waitFor({ timeout: 6000 });
  const q = await p.context().newPage();
  await q.goto(origin + "/#/monitor");
  await p.goto(origin + "/#/workspace");
  await p.getByLabel("Tài khoản").fill("cuong", { timeout: 7000 });
  await p.getByLabel("Mật khẩu").fill(password + "1");
  await p.getByLabel("Mật khẩu").press("Enter");
  await p
    .getByRole("button", { name: /Cường.*Vận hành/ })
    .first()
    .waitFor({ timeout: 7000 });
  await q.locator('[data-pane="monitor"]').waitFor({ timeout: 7000 });
  assert.deepEqual(errors, []);
  console.log(
    "Passed: health, static files, API, credentials, isolated restart, workspace and monitor",
  );
} finally {
  await browser?.close();
  await stop();
  await rm(dir, { recursive: true, force: true });
}
