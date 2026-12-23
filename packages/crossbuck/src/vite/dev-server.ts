import path from "node:path";
import { getRequestListener } from "@hono/node-server";
import { isRunnableDevEnvironment, type ViteDevServer } from "vite";

type ServerEntry = {
  default: {
    fetch: (request: Request) => Response | Promise<Response>;
  };
};

/** リクエストを、サーバーの入口のfetchに渡す */
export const createServerEntryListener = (server: ViteDevServer, serverEntryFile: string) => {
  const ssr = server.environments.ssr;
  if (!ssr || !isRunnableDevEnvironment(ssr)) {
    throw new Error("Vite's ssr environment cannot run modules");
  }
  return getRequestListener(async (request) => {
    try {
      const entry = await ssr.runner.import<ServerEntry>(serverEntryFile);
      return await entry.default.fetch(request);
    } catch (error) {
      if (error instanceof Error) {
        server.ssrFixStacktrace(error);
      }
      console.error(error);
      return new Response("Internal Server Error", { status: 500 });
    }
  });
};

/** pagesファイルが変わったら読み直し、ブラウザに全体を読み込み直させる */
export const watchPagesFile = (server: ViteDevServer, pagesFile: string, loadPages: () => Promise<void>) => {
  const reloadPages = async () => {
    try {
      await loadPages();
    } catch (error) {
      server.config.logger.error(`Failed to load ${pagesFile}`, {
        error: error instanceof Error ? error : null,
      });
      return;
    }
    for (const environment of Object.values(server.environments)) {
      environment.moduleGraph.invalidateAll();
    }
    server.ws.send({ type: "full-reload" });
  };
  server.watcher.add(pagesFile);
  server.watcher.on("change", (file) => {
    if (path.resolve(file) === pagesFile) {
      void reloadPages();
    }
  });
};
