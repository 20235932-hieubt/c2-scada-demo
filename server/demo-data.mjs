import { demoShift } from "./store/demo.ts";
import { mkdirSync, writeFileSync } from "node:fs";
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

if (process.argv.includes("--serve")) {
  process.env.C2_DATA_DIR = ".c2/demo";
  const { createServer } = await import("vite");
  const server = await createServer({
    server: { host: "127.0.0.1", port: 5188, strictPort: true },
  });
  await server.listen();
  server.printUrls();
}
