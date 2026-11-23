import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { tabCommands } from "./test/browser/commands.js";

export default defineConfig({
  resolve: {
    alias: [
      { find: /^crossbuck$/, replacement: fileURLToPath(new URL("./src/index.ts", import.meta.url)) },
      { find: /^crossbuck\/client$/, replacement: fileURLToPath(new URL("./src/client.ts", import.meta.url)) },
      {
        find: "virtual:crossbuck/document",
        replacement: fileURLToPath(new URL("./test/helpers/document-stub.ts", import.meta.url)),
      },
    ],
  },
  test: {
    projects: [
      { extends: true, test: { name: "server", include: ["test/server/**/*.test.ts"], environment: "node" } },
      { extends: true, test: { name: "transform", include: ["test/transform/**/*.test.ts"], environment: "node" } },
      {
        extends: true,
        test: { name: "client", include: ["test/client/**/*.test.{ts,tsx}"], environment: "happy-dom" },
      },
      {
        extends: true,
        test: { name: "build", include: ["test/build/**/*.test.ts"], environment: "node", testTimeout: 60_000 },
      },
      {
        extends: true,
        test: {
          name: "browser",
          include: ["test/browser/**/*.test.{ts,tsx}"],
          globalSetup: ["test/browser/setup.ts"],
          browser: {
            commands: tabCommands,
            enabled: true,
            headless: true,
            provider: playwright({ launchOptions: { channel: "chrome" } }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
