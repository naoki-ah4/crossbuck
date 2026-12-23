import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { crossbuck } from "../../../src/vite-plugin.js";

const source = (file: string) => fileURLToPath(new URL(`../../../src/${file}`, import.meta.url));

export default defineConfig({
  base: process.env.FIXTURE_BASE,
  plugins: [
    crossbuck({
      pages: "./app/pages.tsx",
      server: "./app/entry-server.ts",
      client: "./app/entry-client.ts",
      serveClient: process.env.FIXTURE_SERVE_CLIENT !== "false",
    }),
  ],
  build: { outDir: process.env.FIXTURE_OUT_DIR },
  resolve: {
    alias: [
      { find: /^crossbuck\/client$/, replacement: source("client.ts") },
      { find: /^crossbuck$/, replacement: source("index.ts") },
    ],
  },
  logLevel: "silent",
});
