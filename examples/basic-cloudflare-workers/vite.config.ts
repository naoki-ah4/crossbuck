import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts", serveClient: false }),
    command === "build" && cloudflare({ viteEnvironment: { name: "ssr" } }),
  ],
}));
