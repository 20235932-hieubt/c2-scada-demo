import { createServer } from "vite";

export default async function setup() {
  process.env.C2_TEST = "1";
  process.env.VITE_MOCK_PLC = "confirmed";
  const server = await createServer({
    server: { port: 5181, strictPort: true },
    logLevel: "error",
  });
  await server.listen();
  return async () => {
    await server.close();
  };
}
