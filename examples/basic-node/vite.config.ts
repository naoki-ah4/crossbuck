import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [crossbuck({ pages: "./pages.ts", server: "./server.ts", client: "./client.ts" })],
});
