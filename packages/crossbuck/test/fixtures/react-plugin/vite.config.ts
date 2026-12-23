import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { crossbuck } from "../../../src/vite-plugin.js";

const source = (file: string) => fileURLToPath(new URL(`../../../src/${file}`, import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    crossbuck({ pages: "./app/pages.tsx", server: "./app/entry-server.ts", client: "./app/entry-client.ts" }),
  ],
  resolve: {
    alias: [
      { find: /^crossbuck\/client$/, replacement: source("client.ts") },
      { find: /^crossbuck$/, replacement: source("index.ts") },
    ],
  },
  logLevel: "silent",
});
