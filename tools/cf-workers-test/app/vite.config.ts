import { cloudflare } from "@cloudflare/vite-plugin";
import { crossbuck } from "crossbuck/vite";
import { defaultServerConditions, defineConfig } from "vite";

const useCloudflarePlugin = process.env.FIXTURE_CLOUDFLARE_PLUGIN === "true";

export default defineConfig({
  plugins: [
    crossbuck({ pages: "./pages.ts", server: "./server.ts", client: "./client.ts", serveClient: false }),
    useCloudflarePlugin && cloudflare({ configPath: "./wrangler.plugin.json", viteEnvironment: { name: "ssr" } }),
  ],
  environments: useCloudflarePlugin
    ? {}
    : { ssr: { resolve: { conditions: ["workerd", ...defaultServerConditions] } } },
  logLevel: "silent",
});
