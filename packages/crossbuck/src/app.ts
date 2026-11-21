import { renderToResponse } from "./html.js"
import type { RenderResult } from "./render.js"
import { createRoute, createRouter, pageKeyToPathname } from "./routes.js"

export type HandlerContext = {
  request: Request
  params: Record<string, string>
}

export type HandlerResult = RenderResult | Response

export type Handler = (context: HandlerContext) => HandlerResult | Promise<HandlerResult>

const httpMethods = ["GET", "QUERY", "POST", "PUT", "PATCH", "DELETE"] as const

export type HttpMethod = (typeof httpMethods)[number]

export type PageLoaders<M> = Record<string, () => Promise<M>>

export type App = {
  fetch: (request: Request) => Promise<Response>
}

const isHttpMethod = (method: string): method is HttpMethod => httpMethods.some((httpMethod) => httpMethod === method)

const findHandler = <M>(page: M, method: string): Handler | undefined => {
  if (!isHttpMethod(method) || typeof page !== "object" || page === null) {
    return undefined
  }
  const exported = new Map(Object.entries(page)).get(method)
  return typeof exported === "function" ? exported : undefined
}

export const createApp = <M>(pages: PageLoaders<M>): App => {
  const routes = Object.entries(pages).map(([key, load]) => createRoute(pageKeyToPathname(key), load))
  const findPage = createRouter(routes)

  const fetch = async (request: Request): Promise<Response> => {
    const match = findPage(new URL(request.url).pathname)
    if (!match) {
      return new Response("Not Found", { status: 404 })
    }
    const page = await match.value()
    const handler = findHandler(page, request.method)
    if (!handler) {
      return new Response("Method Not Allowed", { status: 405 })
    }
    const result = await handler({ request, params: match.params })
    return result instanceof Response ? result : renderToResponse(result)
  }

  return { fetch }
}
