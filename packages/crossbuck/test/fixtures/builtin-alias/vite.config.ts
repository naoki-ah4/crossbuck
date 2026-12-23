import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { crossbuck } from "../../../src/vite-plugin.js";

const source = (file: string) => fileURLToPath(new URL(`../../../src/${file}`, import.meta.url));

export default defineConfig({
  plugins: [crossbuck({ pages: "./app/pages.tsx", server: "./app/entry-server.ts", client: "./app/entry-client.ts" })],
  resolve: {
    alias: [
      { find: /^crossbuck\/client$/, replacement: source("client.ts") },
      { find: /^crossbuck$/, replacement: source("index.ts") },
      { find: /^fs$/, replacement: fileURLToPath(new URL("./lib/fs-shim.ts", import.meta.url)) },
    ],
  },
  logLevel: "silent",
});
