import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createBuilder, createServer, mergeConfig, type InlineConfig, type ViteDevServer } from "vite";
import { crossbuck, type CrossbuckPluginOptions } from "../../src/vite/plugin.js";

const source = (file: string) => fileURLToPath(new URL(`../../src/${file}`, import.meta.url));

export const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

type FixtureOptions = Partial<CrossbuckPluginOptions> & {
  vite?: InlineConfig;
};

/** fixtureをrootにした設定。入口を指定しなければ、fixtures/minimal/app のものを使う */
export const fixtureConfig = (name: string, { vite = {}, ...entries }: FixtureOptions = {}): InlineConfig =>
  mergeConfig(
    {
      root: fixture(name),
      configFile: false,
      logLevel: "silent",
      plugins: [
        crossbuck({
          pages: "../minimal/app/pages.tsx",
          server: "../minimal/app/entry-server.ts",
          client: "../minimal/app/entry-client.ts",
          ...entries,
        }),
      ],
      resolve: {
        alias: [
          { find: /^crossbuck\/client$/, replacement: source("client/index.ts") },
          { find: /^crossbuck$/, replacement: source("index.ts") },
        ],
      },
    },
    vite,
  );

export const basicAppConfig = (vite: InlineConfig = {}): InlineConfig =>
  fixtureConfig("basic-app", {
    pages: "./pages.tsx",
    server: "./server.ts",
    client: "./client.ts",
    vite: mergeConfig(
      {
        environments: {
          client: {
            build: {
              rolldownOptions: {
                output: {
                  codeSplitting: {
                    groups: [{ name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
                  },
                },
              },
            },
          },
        },
      },
      vite,
    ),
  });

/** `vite build` と同じ手順でビルドする */
export const build = async (config: InlineConfig, outDir?: string): Promise<void> => {
  const builder = await createBuilder(outDir === undefined ? config : mergeConfig(config, { build: { outDir } }));
  await builder.buildApp();
};

export type DevServer = {
  vite: ViteDevServer;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  close: () => Promise<void>;
};

export const startDevServer = async (config: InlineConfig): Promise<DevServer> => {
  const vite = await createServer(mergeConfig(config, { server: { middlewareMode: true } }));
  const http = createHttpServer(vite.middlewares);
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  const address = http.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("the dev server has no port");
  }
  return {
    vite,
    request: (path, init) => fetch(`http://127.0.0.1:${address.port}${path}`, init),
    close: async () => {
      await new Promise<void>((resolve) => http.close(() => resolve()));
      await vite.close();
    },
  };
};
