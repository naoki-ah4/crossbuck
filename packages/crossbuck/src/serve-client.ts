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

const fileResponse = async (filePath: string, pathname: string, method: string): Promise<Response> => {
  const headers = new Headers({
    "Content-Type": contentTypes.get(path.extname(filePath)) ?? "application/octet-stream",
  });
  if (pathname.startsWith("/assets/")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  return new Response(method === "HEAD" ? null : await readFile(filePath), { headers });
};

/** クライアントの出力にあるファイルへのGETとHEADに応え、それ以外をappのfetchに渡す */
export const serveClientFiles = <App extends { fetch: FetchHandler }>(app: App, clientDirectoryUrl: URL): App => {
  const clientDirectory = path.resolve(fileURLToPath(clientDirectoryUrl));
  return {
    ...app,
    fetch: async (request) => {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return app.fetch(request);
      }
      const { pathname } = new URL(request.url);
      const filePath = await findFile(clientDirectory, pathname).catch(() => undefined);
      return filePath ? fileResponse(filePath, pathname, request.method) : app.fetch(request);
    },
  };
};
