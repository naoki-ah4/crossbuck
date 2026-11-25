import { openAsBlob } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { loadConfigFromFile } from "vite";
import { functionOf } from "./page-module.js";
import { defaultOutDir, outputDirectories } from "./vite-plugin.js";

type FetchHandler = (request: Request) => Response | Promise<Response>;

const findServerEntryFetch = <E>(entry: E): FetchHandler | undefined => {
  if (typeof entry !== "object" || entry === null || !("default" in entry)) {
    return undefined;
  }
  const app = entry.default;
  if (typeof app !== "object" || app === null || !("fetch" in app)) {
    return undefined;
  }
  return functionOf<FetchHandler>()(app.fetch)?.bind(app);
};

export type StartOptions = {
  port: number;
};

const contentTypes = new Map([
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".webp", "image/webp"],
  [".ico", "image/x-icon"],
  [".woff2", "font/woff2"],
]);

const findStaticFile = async (clientDirectory: string, pathname: string): Promise<string | undefined> => {
  const filePath = path.join(clientDirectory, decodeURIComponent(pathname));
  const isInsideClientDirectory = filePath.startsWith(`${clientDirectory}${path.sep}`);
  if (!isInsideClientDirectory) {
    return undefined;
  }
  const fileStat = await stat(filePath).catch(() => undefined);
  return fileStat?.isFile() ? filePath : undefined;
};

const serveStaticFile = async (filePath: string, pathname: string): Promise<Response> => {
  const headers = new Headers({
    "Content-Type": contentTypes.get(path.extname(filePath)) ?? "application/octet-stream",
  });
  if (pathname.startsWith("/assets/")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  return new Response(await openAsBlob(filePath), { headers });
};

export type ProductionServerOptions = {
  root?: string;
  outDir?: string;
};

const readConfiguredOutDir = async (root: string): Promise<string> => {
  const loaded = await loadConfigFromFile({ command: "build", mode: "production" }, undefined, root);
  return loaded?.config.build?.outDir ?? defaultOutDir;
};

export const createProductionServer = async ({
  root = process.cwd(),
  outDir,
}: ProductionServerOptions = {}): Promise<Server> => {
  outDir ??= await readConfiguredOutDir(root);
  const directories = outputDirectories(path.resolve(root, outDir));
  const entryPath = path.join(directories.server, "index.js");
  const fetch = findServerEntryFetch(await import(pathToFileURL(entryPath).href));
  if (!fetch) {
    throw new Error(`${entryPath} must export a default object with a fetch method, such as a Hono app`);
  }

  const listener = getRequestListener(async (request) => {
    const { pathname } = new URL(request.url);
    const staticFile =
      request.method === "GET" || request.method === "HEAD"
        ? await findStaticFile(directories.client, pathname)
        : undefined;
    return staticFile ? serveStaticFile(staticFile, pathname) : fetch(request);
  });

  return createServer((incoming, outgoing) => {
    void listener(incoming, outgoing);
  });
};

export const startServer = async ({ port }: StartOptions): Promise<void> => {
  const server = await createProductionServer();
  server.listen(port, () => {
    console.log(`http://localhost:${port}`);
  });
};
