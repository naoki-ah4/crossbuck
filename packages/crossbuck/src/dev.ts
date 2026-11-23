import { createServer as createHttpServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { createServer as createViteServer, isRunnableDevEnvironment, type ViteDevServer } from "vite";
import { assertCrossbuckPlugin, serverEntryModuleId } from "./vite-plugin.js";

type ServerEntry = {
  default: {
    fetch: (request: Request) => Response | Promise<Response>;
  };
};

export type DevServer = {
  vite: ViteDevServer;
  fetch: (request: Request) => Promise<Response>;
  close: () => Promise<void>;
};

export type CreateDevServerOptions = {
  root?: string;
};

export const createDevServer = async ({ root = process.cwd() }: CreateDevServerOptions = {}): Promise<DevServer> => {
  const vite = await createViteServer({ root, server: { middlewareMode: true }, appType: "custom" });
  assertCrossbuckPlugin(vite.config);
  const ssr = vite.environments.ssr;
  if (!ssr || !isRunnableDevEnvironment(ssr)) {
    throw new Error("Vite's ssr environment cannot run modules");
  }

  const fetch = async (request: Request): Promise<Response> => {
    try {
      const entry = await ssr.runner.import<ServerEntry>(serverEntryModuleId);
      return await entry.default.fetch(request);
    } catch (error) {
      if (error instanceof Error) {
        vite.ssrFixStacktrace(error);
      }
      console.error(error);
      return new Response("Internal Server Error", { status: 500 });
    }
  };

  return { vite, fetch, close: () => vite.close() };
};

export type DevOptions = {
  port: number;
};

export const startDevServer = async ({ port }: DevOptions): Promise<void> => {
  const devServer = await createDevServer();
  const listener = getRequestListener(devServer.fetch);
  devServer.vite.middlewares.use((incoming, outgoing) => {
    void listener(incoming, outgoing);
  });
  createHttpServer(devServer.vite.middlewares).listen(port, () => {
    console.log(`http://localhost:${port}`);
  });
};
