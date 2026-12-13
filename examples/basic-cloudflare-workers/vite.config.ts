import { cloudflare } from "@cloudflare/vite-plugin";
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  plugins: [
    crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts", serveClient: false }),
    command === "build" && cloudflare({ viteEnvironment: { name: "ssr" } }),
  ],
}));
