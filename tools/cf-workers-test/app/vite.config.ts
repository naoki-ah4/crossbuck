import { cloudflare } from "@cloudflare/vite-plugin";
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    crossbuck({ pages: "./pages.ts", server: "./server.ts", client: "./client.ts", serveClient: false }),
    process.env.FIXTURE_CLOUDFLARE_PLUGIN === "true" &&
      cloudflare({ configPath: "./wrangler.plugin.json", viteEnvironment: { name: "ssr" } }),
  ],
  logLevel: "silent",
});
