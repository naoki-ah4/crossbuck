import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

type FetchHandler = (request: Request) => Response | Promise<Response>;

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

const findFile = async (clientDirectory: string, pathname: string): Promise<string | undefined> => {
  const filePath = path.join(clientDirectory, decodeURIComponent(pathname));
  if (!filePath.startsWith(`${clientDirectory}${path.sep}`)) {
    return undefined;
  }
  const fileStat = await stat(filePath).catch(() => undefined);
  return fileStat?.isFile() ? filePath : undefined;
};

const fileResponse = async (filePath: string, clientPathname: string, method: string): Promise<Response> => {
  const headers = new Headers({
    "Content-Type": contentTypes.get(path.extname(filePath)) ?? "application/octet-stream",
  });
  if (clientPathname.startsWith("/assets/")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  return new Response(method === "HEAD" ? null : await readFile(filePath), { headers });
};

const toClientPathname = (pathname: string, basePath: string): string | undefined =>
  pathname.startsWith(basePath) ? `/${pathname.slice(basePath.length)}` : undefined;

/**
 * クライアントの出力にあるファイルへのGETとHEADに応え、それ以外をappのfetchに渡す
 * @param basePath Viteの`base`。`/`で始まらないときは`/`として扱う
 */
export const serveClientFiles = <App extends { fetch: FetchHandler }>(
  app: App,
  clientDirectoryUrl: URL,
  basePath = "/",
): App => {
  const clientDirectory = path.resolve(fileURLToPath(clientDirectoryUrl));
  const normalizedBasePath = basePath.startsWith("/") ? `${basePath.replace(/\/+$/, "")}/` : "/";
  return {
    ...app,
    fetch: async (request) => {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return app.fetch(request);
      }
      const clientPathname = toClientPathname(new URL(request.url).pathname, normalizedBasePath);
      if (clientPathname === undefined) {
        return app.fetch(request);
      }
      const filePath = await findFile(clientDirectory, clientPathname).catch(() => undefined);
      return filePath ? fileResponse(filePath, clientPathname, request.method) : app.fetch(request);
    },
  };
};
