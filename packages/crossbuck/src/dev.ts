import { createServer as createHttpServer } from "node:http"
import { getRequestListener } from "@hono/node-server"
import { createServer as createViteServer, isRunnableDevEnvironment } from "vite"
import { crossbuck } from "./vite-plugin.js"

type ServerEntry = {
  default: {
    fetch: (request: Request) => Response | Promise<Response>
  }
}

export type DevOptions = {
  port: number
}

export const startDevServer = async ({ port }: DevOptions): Promise<void> => {
  const vite = await createViteServer({ plugins: [crossbuck()], server: { middlewareMode: true }, appType: "custom" })
  const ssr = vite.environments.ssr
  if (!ssr || !isRunnableDevEnvironment(ssr)) {
    throw new Error("Vite's ssr environment cannot run modules")
  }

  const listener = getRequestListener(async (request) => {
    try {
      const entry = await ssr.runner.import<ServerEntry>("/server.ts")
      return await entry.default.fetch(request)
    } catch (error) {
      if (error instanceof Error) {
        vite.ssrFixStacktrace(error)
      }
      console.error(error)
      return new Response("Internal Server Error", { status: 500 })
    }
  })

  vite.middlewares.use((incoming, outgoing) => listener(incoming, outgoing))
  createHttpServer(vite.middlewares).listen(port, () => {
    console.log(`http://localhost:${port}`)
  })
}
