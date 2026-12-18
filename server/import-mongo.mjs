import { MongoClient } from "mongodb";
import { readFile } from "node:fs/promises";
import { Ledger } from "./store/ledger.ts";

async function run() {
  const filename = process.argv[2];
  if (!filename)
    throw Error(
      "Provide a local operations.json or Supabase payload JSON file.",
    );
  const source = JSON.parse(await readFile(filename, "utf8"));
  if (Array.isArray(source) && source.length !== 1)
    throw Error("Expected exactly one shift");
  const item = Array.isArray(source) ? source[0] : source;
  const data = item.payload ?? item;
  const snapshot = data.ledger ?? data;
  if (
    !Array.isArray(snapshot.data?.logs) ||
    !Array.isArray(snapshot.data?.tickets) ||
    !snapshot.shift ||
    !Number.isSafeInteger(snapshot.data.version)
  )
    throw Error("Invalid C2 snapshot");
  const ledger = snapshot.jobs
    ? Ledger.restore(snapshot)
    : new Ledger("", snapshot);
  if (ledger.overview().pending.length)
    throw Error("Resolve pending simulated commands before importing.");
  console.log(
    "Tickets:",
    ledger.data.tickets.length,
    "Events:",
    ledger.data.logs.length,
  );
  if (process.argv[3] === "--apply") {
    const name = process.env.MONGODB_DB || "c2_demo";
    if (!/^[a-zA-Z0-9_-]{1,63}$/.test(name) || !process.env.MONGODB_URI)
      throw Error("Set MONGODB_URI and check MONGODB_DB");
    const client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 6000,
    });
    try {
      const col = client.db(name).collection("c2_state");
      const existing = await col.findOne({ _id: "shift" });
      const payload = JSON.parse(
        JSON.stringify({
          ledger: ledger.snapshot(),
          sessions: [],
          failures: [],
        }),
      );
      if (!existing)
        await col.insertOne({ _id: "shift", revision: 1, payload });
      else {
        const result = await col.updateOne(
          { _id: "shift", revision: 0, payload: { $type: "null" } },
          { $set: { revision: 1, payload } },
        );
        if (!result.matchedCount)
          throw Error("Target already populated. Use a new MONGODB_DB.");
      }
      console.log("Imported into", name);
    } finally {
      await client.close();
    }
  } else console.log("Dry run only. No database changes.");
}
run().catch((error) => {
  console.error(
    error.constructor === Error
      ? error.message
      : "Cannot import. Check the snapshot, database access and connection settings.",
  );
  process.exitCode = 1;
});
