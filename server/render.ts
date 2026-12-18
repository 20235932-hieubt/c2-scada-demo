import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, extname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const password = process.env.C2_DEMO_PASSWORD;
if (!password || password.trim().length < 12 || password.length > 128) {
  throw Error(
    "Set C2_DEMO_PASSWORD to a private demo password of 12–128 characters.",
  );
}
const port = Number(process.env.PORT || 10000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Invalid PORT");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const data = resolve(process.env.C2_DATA_DIR || ".c2");
if (data === resolve(dist) || data.startsWith(resolve(dist) + sep))
  throw Error("Keep C2_DATA_DIR outside dist");
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
};
// Only serve the small, known build artifacts. Never resolve a request as a filesystem path.
const assets = new Map<string, { type: string; bytes: Buffer }>();
for (const file of readdirSync(dist, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!file.isFile()) continue;
  const type = types[extname(file.name)];
  if (!type) continue;
  const path = resolve(file.parentPath, file.name);
  const key = "/" + relative(dist, path).split(sep).join("/");
  if (key.split("/").some((p) => p.startsWith("."))) continue;
  assets.set(key, { type, bytes: readFileSync(path) });
}
if (!assets.has("/index.html")) throw Error("Run npm run build first");
const { api } = await import("./auth.ts");
const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  res.setHeader("Cache-Control", "no-store");
  const path = req.url?.split("?")[0] || "/";
  const fail = (status: number) => {
    res.statusCode = status;
    res.end();
  };
  try {
    if (path.startsWith("/api/")) {
      await api(req, res, () => fail(404));
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") return fail(405);
    if (path === "/healthz") {
      res.setHeader("Content-Type", "text/plain");
      res.end("ok");
      return;
    }
    const file = assets.get(path === "/" ? "/index.html" : path);
    if (!file) return fail(404);
    res.setHeader("Content-Type", file.type);
    res.setHeader("Content-Length", file.bytes.length);
    if (path.startsWith("/assets/"))
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.end(req.method === "HEAD" ? undefined : file.bytes);
  } catch {
    if (!res.headersSent) fail(500);
    else res.destroy();
  }
});
server.listen(
  port,
  process.env.RENDER === "true" ? "0.0.0.0" : "127.0.0.1",
  () => console.log("C2 listening on port " + port),
);
process.once("SIGTERM", () => server.close());
