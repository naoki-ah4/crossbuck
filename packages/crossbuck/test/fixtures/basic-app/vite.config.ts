import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"

const source = (file: string) => fileURLToPath(new URL(`../../../src/${file}`, import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      { find: /^crossbuck\/client$/, replacement: source("client.ts") },
      { find: /^crossbuck$/, replacement: source("index.ts") },
    ],
  },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: { groups: [{ name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] },
          },
        },
      },
    },
  },
  logLevel: "silent",
})
