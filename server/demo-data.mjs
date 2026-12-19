import { demoShift } from "./store/demo.ts";
import { mkdirSync, writeFileSync } from "node:fs";
const simulation = process.argv.includes("--simulate");
const arg = (name) =>
  process.argv.find((v) => v.startsWith("--" + name + "="))?.split("=")[1];
const port = Number(arg("port") || 5188);
if (simulation) {
  const code = arg("case");
  if (
    !code ||
    !/^[a-zA-Z0-9_-]{1,32}$/.test(code) ||
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535
  )
    throw Error("Dùng --simulate --case=nhom1 --port=5197");
  process.env.C2_SIMULATION = code;
  process.env.C2_TEST = "1";
} else {
  const { ledger } = demoShift();
  mkdirSync(".c2/demo", { recursive: true });
  try {
    writeFileSync(".c2/demo/operations.json", JSON.stringify(ledger, null, 2), {
      flag: "wx",
    });
    console.log(
      "Created .c2/demo/operations.json",
      ledger.data.tickets.length,
      "tickets",
      ledger.data.logs.length,
      "events",
    );
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.log("Keeping existing demo data.");
  }
}
if (process.argv.includes("--serve")) {
  if (!simulation) process.env.C2_DATA_DIR = ".c2/demo";
  const { createServer } = await import("vite");
  const server = await createServer({
    server: { host: "127.0.0.1", port, strictPort: true },
  });
  await server.listen();
  server.printUrls();
}
