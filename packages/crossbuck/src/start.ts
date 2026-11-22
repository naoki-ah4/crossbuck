import { openAsBlob } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { getRequestListener } from "@hono/node-server"
import { clientOutDir, serverOutDir } from "./vite-plugin.js"

type ServerEntry = {
  default: {
    fetch: (request: Request) => Response | Promise<Response>
  }
}

export type StartOptions = {
  port: number
}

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
])

const findStaticFile = async (clientDirectory: string, pathname: string): Promise<string | undefined> => {
  const filePath = path.join(clientDirectory, decodeURIComponent(pathname))
  const isInsideClientDirectory = filePath.startsWith(`${clientDirectory}${path.sep}`)
  if (!isInsideClientDirectory || filePath.startsWith(path.join(clientDirectory, ".vite"))) {
    return undefined
  }
  const fileStat = await stat(filePath).catch(() => undefined)
  return fileStat?.isFile() ? filePath : undefined
}

const serveStaticFile = async (filePath: string, pathname: string): Promise<Response> => {
  const headers = new Headers({
    "Content-Type": contentTypes.get(path.extname(filePath)) ?? "application/octet-stream",
  })
  if (pathname.startsWith("/assets/")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable")
  }
  return new Response(await openAsBlob(filePath), { headers })
}

export const startServer = async ({ port }: StartOptions): Promise<void> => {
  const root = process.cwd()
  const clientDirectory = path.join(root, clientOutDir)
  const entryUrl = pathToFileURL(path.join(root, serverOutDir, "index.js")).href
  const entry: ServerEntry = await import(entryUrl)

  const listener = getRequestListener(async (request) => {
    const { pathname } = new URL(request.url)
    const staticFile =
      request.method === "GET" || request.method === "HEAD" ? await findStaticFile(clientDirectory, pathname) : undefined
    return staticFile ? serveStaticFile(staticFile, pathname) : entry.default.fetch(request)
  })

  createServer(listener).listen(port, () => {
    console.log(`http://localhost:${port}`)
  })
}
