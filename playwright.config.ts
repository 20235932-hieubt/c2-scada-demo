import { defineConfig } from "@playwright/test";
export default defineConfig({
  use: {
    baseURL: "http://localhost:5181",
    channel: process.env.CHANNEL || "msedge",
    viewport: { width: 3840, height: 1080 },
    actionTimeout: 3000,
  },
  globalSetup: "./tests/server.ts",
});

