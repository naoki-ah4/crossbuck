import { isBuiltin } from "node:module";
import path from "node:path";
import { type Plugin } from "vite";
import { builtinImportError } from "./builtin-imports.js";
import {
  toRootRelativePath,
  devClientEntry,
  type ClientEntryOutput,
  findClientEntryOutput,
  builtClientEntry,
  clientEntryModule,
} from "./client-entry.js";
import { createServerEntryListener, watchPagesFile } from "./dev-server.js";
import { hotUpdateModuleId, resolvedHotUpdateModuleId, hotUpdateModule } from "./hot-update.js";
import { type PageFiles, loadPageFiles } from "./page-files.js";
import { transformPageModule } from "./page-transform.js";
import { stripTypes } from "./parse.js";

const documentModuleId = "virtual:crossbuck/document";
const resolvedDocumentModuleId = `\0${documentModuleId}`;

const browserExternalId = "__vite-browser-external";

/** Vite は依存の走査で `scan: true` を渡すが、フックの型には無い */
const isDependencyScan = (options: object) => "scan" in options && options.scan === true;

const defaultOutDir = "dist";

type OutputDirectories = {
  client: string;
  server: string;
};

const outputDirectories = (outDir: string): OutputDirectories => ({
  client: path.join(outDir, "client"),
  server: path.join(outDir, "server"),
});

export type CrossbuckPluginOptions = {
  /** import.meta.globでページとエラー画面を読み込むファイル。rootからの相対パス */
  pages: string;
  /** サーバーの入口。rootからの相対パス */
  server: string;
  /** ブラウザの入口。rootからの相対パス */
  client: string;
  /**
   * 開発サーバーのリクエストを、Viteのssr環境で動かしたサーバーの入口に渡すか。既定はtrue。
   * `@cloudflare/vite-plugin` のように、ほかのプラグインがリクエストを受けるときはfalseにする。
   * falseでも、pagesファイルの変更は監視する
   */
  devServer?: boolean;
};

export const crossbuck = ({ pages, server, client, devServer = true }: CrossbuckPluginOptions): Plugin => {
  const state: {
    root: string;
    base: string;
    command: "build" | "serve";
    directories: OutputDirectories;
    pagesFile: string;
    serverEntryFile: string;
    clientEntryFile: string;
    clientEntry: string;
    clientEntryOutput: ClientEntryOutput | undefined;
    pageFiles: PageFiles;
  } = {
    root: "",
    base: "/",
    command: "serve",
    directories: outputDirectories(defaultOutDir),
    pagesFile: "",
    serverEntryFile: "",
    clientEntryFile: "",
    clientEntry: "",
    clientEntryOutput: undefined,
    pageFiles: { isPage: () => false, toPageKey: (file) => file },
  };
  return {
    name: "crossbuck",
    sharedDuringBuild: true,
    config: (userConfig, { command }) => {
      const root = path.resolve(userConfig.root ?? process.cwd());
      state.directories = outputDirectories(userConfig.build?.outDir ?? defaultOutDir);
      return {
        appType: "custom",
        builder: {},
        ssr: { noExternal: command === "build" ? true : ["crossbuck"] },
        environments: {
          client: {
            build: {
              outDir: state.directories.client,
              rolldownOptions: { input: path.resolve(root, client) },
            },
          },
          ssr: {
            define:
              command === "build"
                ? { "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV ?? "production") }
                : {},
            build: {
              outDir: state.directories.server,
              rolldownOptions: { input: { index: path.resolve(root, server) } },
            },
          },
        },
      };
    },
    configResolved: async (config) => {
      state.root = config.root;
      state.base = config.base;
      state.command = config.command;
      state.pagesFile = path.resolve(config.root, pages);
      state.serverEntryFile = path.resolve(config.root, server);
      state.clientEntryFile = path.resolve(config.root, client);
      state.clientEntry = toRootRelativePath(config.root, state.clientEntryFile);
      state.pageFiles = await loadPageFiles(state.pagesFile, config.root);
    },
    buildApp: async (builder) => {
      const { client: clientEnvironment, ssr } = builder.environments;
      if (!clientEnvironment || !ssr) {
        throw new Error("Vite's client and ssr environments were not found");
      }
      await builder.build(clientEnvironment);
      await builder.build(ssr);
    },
    configureServer: (server) => {
      watchPagesFile(server, state.pagesFile, async () => {
        state.pageFiles = await loadPageFiles(state.pagesFile, state.root);
      });
      if (!devServer) {
        return undefined;
      }
      const listener = createServerEntryListener(server, state.serverEntryFile);
      return () => {
        server.middlewares.use((incoming, outgoing) => {
          void listener(incoming, outgoing);
        });
      };
    },
    hotUpdate({ file, modules, server }) {
      if (this.environment.config.consumer !== "server" || modules.length === 0) {
        return;
      }
      const client = server.environments.client;
      if (client && !client.moduleGraph.getModulesByFile(file)?.size) {
        client.hot.send({ type: "full-reload", path: "*", triggeredBy: file });
      }
    },
    resolveId: {
      order: "pre",
      async handler(id, importer, options) {
        if (importer && !isDependencyScan(options) && this.environment.config.consumer === "client" && isBuiltin(id)) {
          const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });
          if (resolved?.id === `${browserExternalId}:${id}`) {
            throw builtinImportError(importer, [id]);
          }
          return resolved;
        }
        if (id === documentModuleId) {
          return resolvedDocumentModuleId;
        }
        if (id === hotUpdateModuleId) {
          return resolvedHotUpdateModuleId;
        }
        return undefined;
      },
    },
    load: (id) => {
      if (id === resolvedHotUpdateModuleId) {
        return hotUpdateModule;
      }
      if (id !== resolvedDocumentModuleId) {
        return undefined;
      }
      if (state.command === "serve") {
        return clientEntryModule(devClientEntry(state.clientEntry));
      }
      if (!state.clientEntryOutput) {
        throw new Error(`Build the client before the server: the output of ${state.clientEntry} was not found`);
      }
      return clientEntryModule(builtClientEntry(state.clientEntryOutput, state.base));
    },
    generateBundle(_, bundle) {
      if (this.environment.config.consumer !== "client") {
        return;
      }
      state.clientEntryOutput = findClientEntryOutput(bundle, state.clientEntryFile, state.pageFiles);
    },
    transform: {
      order: "pre",
      filter: { id: /\.[jt]sx?(\?.*)?$/ },
      async handler(code, id) {
        if (!state.pageFiles.isPage(id)) {
          return undefined;
        }
        const environment = this.environment.config.consumer === "server" ? "server" : "client";
        const stripped = await stripTypes(id, code);
        return { code: transformPageModule(id, stripped.code, environment), map: stripped.map };
      },
    },
  };
};
