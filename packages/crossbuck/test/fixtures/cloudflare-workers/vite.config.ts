import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defaultServerConditions, defineConfig } from "vite";
import { crossbuck } from "../../../src/vite/index.js";

const source = (file: string) => fileURLToPath(new URL(`../../../src/${file}`, import.meta.url));

const useCloudflarePlugin = process.env.FIXTURE_CLOUDFLARE_PLUGIN === "true";

export default defineConfig({
  plugins: [
    crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts", devServer: !useCloudflarePlugin }),
    useCloudflarePlugin && cloudflare({ configPath: "./wrangler.plugin.json", viteEnvironment: { name: "ssr" } }),
  ],
  resolve: {
    alias: [
      { find: /^crossbuck\/client$/, replacement: source("client/index.ts") },
      { find: /^crossbuck$/, replacement: source("index.ts") },
    ],
  },
  environments: useCloudflarePlugin
    ? {}
    : { ssr: { resolve: { conditions: ["workerd", ...defaultServerConditions] } } },
  logLevel: "silent",
});
