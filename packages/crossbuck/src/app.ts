import { renderToNavigationResponse, renderToResponse } from "./html.js"
import {
  allMethodsHandlerName,
  findComponentName,
  findExportedFunction,
  isHttpMethod,
  navigationHeader,
  type PageData,
} from "./page-module.js"
import type { RenderResult } from "./render.js"
import { createRoute, createRouter, isRouteKey } from "./routes.js"

export type HandlerContext = {
  request: Request
  params: Record<string, string>
}

export type HandlerResult = RenderResult | Response

export type Handler = (context: HandlerContext) => HandlerResult | Promise<HandlerResult>

export type PageLoaders<M> = Record<string, () => Promise<M>>

export type App = {
  fetch: (request: Request) => Promise<Response>
}

const findHandler = <M>(page: M, method: string): Handler | undefined =>
  (isHttpMethod(method) ? findExportedFunction(page, method) : undefined) ??
  findExportedFunction(page, allMethodsHandlerName)

const toPageData = <M>(key: string, page: M, result: RenderResult): PageData => {
  const component = findComponentName(page, result.component)
  if (!component) {
    throw new Error(`Cannot identify the component passed to render() in ${key}. Pass a component by name, e.g. render(Page, props).`)
  }
  const layout = result.options.layout ? findComponentName(page, result.options.layout) : undefined
  if (result.options.layout && !layout) {
    throw new Error(`Cannot identify the layout passed to render() in ${key}. Pass a layout by name in an object literal, e.g. { layout: MainLayout }.`)
  }
  return { page: key, component, layout, props: result.props }
}

const isDecodablePath = (pathname: string): boolean => {
  try {
    decodeURI(pathname)
    return true
  } catch {
    return false
  }
}

export const createApp = <M>(pages: PageLoaders<M>): App => {
  const routes = Object.entries(pages)
    .filter(([key]) => isRouteKey(key))
    .map(([key, load]) => createRoute(key, { key, load }))
  const findPage = createRouter(routes)

  const handle = async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url)
    if (!isDecodablePath(pathname)) {
      return new Response("Bad Request", { status: 400 })
    }
    const match = findPage(pathname)
    if (!match) {
      return new Response("Not Found", { status: 404 })
    }
    const page = await match.value.load()
    const handler = findHandler(page, request.method)
    if (!handler) {
      return new Response("Method Not Allowed", { status: 405 })
    }
    const result = await handler({ request, params: match.params })
    if (result instanceof Response) {
      return result
    }
    const pageData = toPageData(match.value.key, page, result)
    return request.headers.has(navigationHeader)
      ? renderToNavigationResponse(result, pageData)
      : renderToResponse(result, pageData)
  }

  const fetch = async (request: Request): Promise<Response> => {
    try {
      return await handle(request)
    } catch (error) {
      console.error(error)
      return new Response("Internal Server Error", { status: 500 })
    }
  }

  return { fetch }
}
