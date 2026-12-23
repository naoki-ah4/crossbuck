import { readFile } from "node:fs/promises";
import { isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin, ResolvedConfig, Rolldown } from "vite";
import { hotUpdateEventName } from "./page-module.js";
import {
  createPageKeyResolver,
  createPageMatcher,
  readPagePatterns,
  type PageKeyResolver,
  type PageMatcher,
} from "./page-patterns.js";
import { builtinImportError, stripTypes, transformPageModule } from "./page-transform.js";

const documentModuleId = "virtual:crossbuck/document";
const resolvedDocumentModuleId = `\0${documentModuleId}`;
const hotUpdateModuleId = "virtual:crossbuck/hot-update";
const resolvedHotUpdateModuleId = `\0${hotUpdateModuleId}`;
export const serverEntryModuleId = "virtual:crossbuck/server-entry";
const resolvedServerEntryModuleId = `\0${serverEntryModuleId}`;
const nodeEntryModuleId = "virtual:crossbuck/node-entry";
const serveClientModuleId = "virtual:crossbuck/serve-client";
const ownModuleIds = new Map([
  [nodeEntryModuleId, "./node-server.js"],
  [serveClientModuleId, "./serve-client.js"],
]);

const browserExternalId = "__vite-browser-external";

/** Vite は依存の走査で `scan: true` を渡すが、フックの型には無い */
const isDependencyScan = (options: object) => "scan" in options && options.scan === true;

export const defaultOutDir = "dist";

export type OutputDirectories = {
  client: string;
  server: string;
};

export const outputDirectories = (outDir: string): OutputDirectories => ({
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
  /** ビルドしたサーバーの fetch でクライアントの出力を配信する。既定は true */
  serveClient?: boolean;
};

export const pluginName = "crossbuck";

export const assertCrossbuckPlugin = (config: Pick<ResolvedConfig, "plugins">): void => {
  if (!config.plugins.some((plugin) => plugin.name === pluginName)) {
    throw new Error(
      `Add crossbuck() to the plugins in vite.config.ts, e.g. plugins: [crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts" })]`,
    );
  }
};

const readPagesFile = async (pagesFile: string): Promise<string> => {
  try {
    return await readFile(pagesFile, "utf8");
  } catch {
    throw new Error(`The pages file ${pagesFile} given to crossbuck() was not found`);
  }
};

type PageFiles = {
  isPage: PageMatcher;
  toPageKey: PageKeyResolver;
};

const loadPageFiles = async (pagesFile: string, root: string): Promise<PageFiles> => {
  const patterns = readPagePatterns(await readPagesFile(pagesFile), pagesFile);
  return {
    isPage: createPageMatcher(patterns, root, pagesFile),
    toPageKey: createPageKeyResolver(patterns, root, pagesFile),
  };
};

const toRootRelativePath = (root: string, file: string): string =>
  path.relative(root, file).split(path.sep).join(path.posix.sep);

type ClientEntry = {
  modules: string[];
  preloads: string[];
  styles: string[];
  pageStyles: Record<string, string[]>;
};

const devClientEntry = (clientEntry: string): ClientEntry => ({
  modules: ["/@vite/client", `/@id/${hotUpdateModuleId}`, `/${clientEntry}`],
  preloads: [],
  styles: [],
  pageStyles: {},
});

type ClientEntryOutput = {
  file: string;
  imports: readonly string[];
  css: readonly string[];
  pageCss: Record<string, string[]>;
};

/** チャンクと、それが静的にimportするチャンクをたどって、読み込むCSSを集める */
const collectImportedCss = (bundle: Rolldown.OutputBundle, chunk: Rolldown.OutputChunk): string[] => {
  const css = new Set<string>();
  const visited = new Set<string>();
  const visit = (current: Rolldown.OutputChunk) => {
    if (visited.has(current.fileName)) {
      return;
    }
    visited.add(current.fileName);
    for (const importedFile of current.imports) {
      const imported = bundle[importedFile];
      if (imported?.type === "chunk") {
        visit(imported);
      }
    }
    for (const cssFile of current.viteMetadata?.importedCss ?? []) {
      css.add(cssFile);
    }
  };
  visit(chunk);
  return [...css];
};

const findClientEntryOutput = (
  bundle: Rolldown.OutputBundle,
  clientEntryFile: string,
  { isPage, toPageKey }: PageFiles,
): ClientEntryOutput | undefined => {
  const chunks = Object.values(bundle).filter((output) => output.type === "chunk");
  const entry = chunks.find((chunk) => chunk.isEntry && chunk.facadeModuleId === clientEntryFile);
  if (!entry) {
    return undefined;
  }
  const pageKeyOf = ({ facadeModuleId }: Rolldown.OutputChunk) =>
    facadeModuleId !== null && isPage(facadeModuleId) ? toPageKey(facadeModuleId) : undefined;
  const pageCss = chunks.flatMap((chunk) => {
    const key = pageKeyOf(chunk);
    return key === undefined ? [] : [[key, collectImportedCss(bundle, chunk)] as const];
  });
  return {
    file: entry.fileName,
    imports: entry.imports,
    css: collectImportedCss(bundle, entry),
    pageCss: Object.fromEntries(pageCss),
  };
};

const builtClientEntry = ({ file, imports, css, pageCss }: ClientEntryOutput, base: string): ClientEntry => {
  const toUrl = (outputFile: string) => `${base}${outputFile}`;
  return {
    modules: [toUrl(file)],
    preloads: imports.map(toUrl),
    styles: css.map(toUrl),
    pageStyles: Object.fromEntries(Object.entries(pageCss).map(([key, files]) => [key, files.map(toUrl)])),
  };
};

const hotUpdateModule = `import.meta.hot.on("vite:afterUpdate", ({ updates }) => {
  if (updates.some(({ type }) => type === "js-update")) {
    window.dispatchEvent(new Event(${JSON.stringify(hotUpdateEventName)}));
  }
});`;

const clientEntryModule = (clientEntry: ClientEntry): string =>
  `export const clientEntry = ${JSON.stringify(clientEntry)}`;

export const crossbuck = ({ pages, server, client, serveClient = true }: CrossbuckPluginOptions): Plugin => {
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
    name: pluginName,
    sharedDuringBuild: true,
    config: (userConfig, { command }) => {
      const root = path.resolve(userConfig.root ?? process.cwd());
      state.directories = outputDirectories(userConfig.build?.outDir ?? defaultOutDir);
      return {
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
              rolldownOptions: { input: { index: serverEntryModuleId, node: nodeEntryModuleId } },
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
    configureServer: (server) => {
      server.watcher.add(state.pagesFile);
      const reloadPages = async () => {
        try {
          state.pageFiles = await loadPageFiles(state.pagesFile, state.root);
        } catch (error) {
          server.config.logger.error(`Failed to load ${state.pagesFile}`, {
            error: error instanceof Error ? error : null,
          });
          return;
        }
        for (const environment of Object.values(server.environments)) {
          environment.moduleGraph.invalidateAll();
        }
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("change", (file) => {
        if (path.resolve(file) === state.pagesFile) {
          void reloadPages();
        }
      });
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
        if (id === serverEntryModuleId) {
          return resolvedServerEntryModuleId;
        }
        const ownModule = ownModuleIds.get(id);
        return ownModule ? this.resolve(ownModule, fileURLToPath(import.meta.url)) : undefined;
      },
    },
    load: (id) => {
      if (id === resolvedHotUpdateModuleId) {
        return hotUpdateModule;
      }
      if (id === resolvedServerEntryModuleId) {
        const userEntry = JSON.stringify(state.serverEntryFile);
        if (state.command === "serve" || !serveClient) {
          return `export { default } from ${userEntry}`;
        }
        return [
          `import app from ${userEntry}`,
          `import { serveClientFiles } from ${JSON.stringify(serveClientModuleId)}`,
          `export default serveClientFiles(app, new URL("../client/", import.meta.url), ${JSON.stringify(state.base)})`,
        ].join(";");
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
