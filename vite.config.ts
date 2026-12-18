import { api } from "./server/auth.ts";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  envPrefix: [
    "VITE_MOCK_",
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
  ],
  define: {
    "import.meta.env.C2_MONGO": JSON.stringify(
      Boolean(process.env.MONGODB_URI),
    ),
  },
  base: "./",
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-runtime",
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.c2/**"] },
    watch: { ignored: ["**/.c2/**"] },
  },

  plugins: [
    react(),
    tailwind(),
    {
      name: "c2-demo",
      configResolved(config) {
        process.env.VITE_MOCK_READBACK ??=
          loadEnv(config.mode, config.root).VITE_MOCK_READBACK || "running";
        process.env.VITE_MOCK_PLC ??=
          loadEnv(config.mode, config.root).VITE_MOCK_PLC || "confirmed";
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => api(req, res, next));
      },
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => api(req, res, next));
      },
    },
  ],
});
