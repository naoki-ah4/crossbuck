import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import { crossbuck } from "../../../src/vite-plugin.js";

const source = (file: string) => fileURLToPath(new URL(`../../../src/${file}`, import.meta.url));

export default defineConfig({
  plugins: [
    crossbuck({ pages: "./pages.ts", server: "./server.ts", client: "./client.ts", serveClient: false }),
    process.env.FIXTURE_CLOUDFLARE_PLUGIN === "true" &&
      cloudflare({ configPath: "./wrangler.plugin.json", viteEnvironment: { name: "ssr" } }),
  ],
  resolve: {
    alias: [
      { find: /^crossbuck\/client$/, replacement: source("client.ts") },
      { find: /^crossbuck$/, replacement: source("index.ts") },
    ],
  },
  logLevel: "silent",
});
