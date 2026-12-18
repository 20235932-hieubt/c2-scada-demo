import { MongoClient, type Document } from "mongodb";

// Reuse one small pool per warm serverless process. The API owns all credentials.
let connection: Promise<MongoClient> | undefined;
async function collection() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw Error("Missing MongoDB configuration");
  const name = process.env.MONGODB_DB || "c2_demo";
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(name)) throw Error("Invalid database name");
  connection ??= new MongoClient(uri, {
    family: 4,
    maxPoolSize: 4,
    minPoolSize: 0,
    maxIdleTimeMS: 60000,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    waitQueueTimeoutMS: 5000,
    writeConcern: { w: "majority" },
  })
    .connect()
    .catch((error) => {
      connection = undefined;
      throw error;
    });
  return (await connection)
    .db(name)
    .collection<{ _id: string; revision: number; payload: Document | null }>(
      "c2_state",
    );
}

export async function mongoState<T extends Document>(
  revision?: number,
  payload?: T,
) {
  const col = await collection();
  const _id = "shift";
  if (revision === undefined) {
    let row = await col.findOne({ _id });
    if (!row) {
      await col.updateOne(
        { _id },
        { $setOnInsert: { revision: 0, payload: null } },
        { upsert: true },
      );
      row = await col.findOne({ _id });
    }
    if (!row || !Number.isSafeInteger(row.revision))
      throw Error("Missing shift");
    return [{ revision: row.revision, payload: row.payload as T | null }];
  }
  if (!payload) throw Error("Missing shift state");
  // Normalize optional fields consistently with the existing JSON persistence format.
  const result = await col.updateOne(
    { _id, revision },
    {
      $set: { payload: JSON.parse(JSON.stringify(payload)) },
      $inc: { revision: 1 },
    },
  );
  return result.matchedCount === 1
    ? [{ revision: revision + 1, payload: null }]
    : [];
}
