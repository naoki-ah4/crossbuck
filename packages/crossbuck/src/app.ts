import { builtInErrorResponse, toError, type ErrorStatus } from "./error-page.js"
import { renderToNavigationResponse, renderToResponse } from "./html.js"
import {
  allMethodsHandlerName,
  findComponentName,
  findExportedFunction,
  httpMethods,
  isHttpMethod,
  navigationHeader,
  type PageData,
} from "./page-module.js"
import type { ErrorResult, RenderResult } from "./render.js"
import { createRoute, createRouter, isRouteKey } from "./routes.js"

export type HandlerContext = {
  request: Request
  params: Record<string, string>
}

export type ErrorHandlerContext = HandlerContext & {
  status: ErrorStatus
  /** ハンドラや描画で起きた例外。それ以外はundefined */
  cause: Error | undefined
}

export type HandlerResult = RenderResult | Response | ErrorResult

export type Handler = (context: HandlerContext) => HandlerResult | Promise<HandlerResult>

export type ErrorHandler = (context: ErrorHandlerContext) => HandlerResult | Promise<HandlerResult>

export type PageLoaders<M> = Record<string, () => Promise<M>>

export type AppOptions = {
  /** パスを持つページを置くディレクトリ。このディレクトリからの相対パスがページのパスになる */
  root: string
  /** エラー画面のモジュールのキー */
  error?: string
}

export type App = {
  fetch: (request: Request) => Promise<Response>
}

const findMethodHandler = <M>(page: M, method: string): Handler | undefined =>
  isHttpMethod(method) ? findExportedFunction(page, method) : undefined

const findHandler = <M>(page: M, method: string): Handler | undefined =>
  findMethodHandler(page, method) ??
  (method === "HEAD" ? findMethodHandler(page, "GET") : undefined) ??
  findExportedFunction(page, allMethodsHandlerName)

const allowedMethods = <M>(page: M): string =>
  httpMethods.filter((method) => method === "OPTIONS" || findHandler(page, method) !== undefined).join(", ")

const isErrorResult = (result: HandlerResult): result is ErrorResult =>
  !(result instanceof Response) && result.kind === "error"

const withHeader = (response: Response, name: string, value: string): Response => {
  const copied = new Response(response.body, response)
  copied.headers.set(name, value)
  return copied
}

const withoutBody = (response: Response): Response => new Response(null, response)

const toPageData = <M>(key: string, page: M, result: RenderResult): PageData => {
  const component = findComponentName(page, result.component)
  if (!component) {
    throw new Error(`Cannot identify the component passed to render() in ${key}. Pass a component by name, e.g. render(Page, props), or list it in include(), e.g. include(Page).`)
  }
  const layout = result.options.layout ? findComponentName(page, result.options.layout) : undefined
  if (result.options.layout && !layout) {
    throw new Error(`Cannot identify the layout passed to render() in ${key}. Pass a layout by name in an object literal, e.g. { layout: MainLayout }, or list it in include(), e.g. include(MainLayout).`)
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

const respond = <M>(request: Request, key: string, page: M, result: RenderResult | Response): Response | Promise<Response> => {
  if (result instanceof Response) {
    return result
  }
  const pageData = toPageData(key, page, result)
  return request.headers.has(navigationHeader)
    ? renderToNavigationResponse(result, pageData)
    : renderToResponse(result, pageData)
}

export const createApp = <M>(pages: PageLoaders<M>, options: AppOptions): App => {
  const loaders = new Map(Object.entries(pages))
  const errorPageKey = options.error
  if (errorPageKey !== undefined && !loaders.has(errorPageKey)) {
    throw new Error(`The error page ${errorPageKey} is not included in the pages passed to createApp`)
  }
  const routes = [...loaders]
    .filter(([key]) => isRouteKey(key, options.root))
    .map(([key, load]) => createRoute(key, options.root, { key, load }))
  const findPage = createRouter(routes)

  const renderErrorPage = async (request: Request, status: ErrorStatus, cause: Error | undefined): Promise<Response> => {
    const load = errorPageKey === undefined ? undefined : loaders.get(errorPageKey)
    if (errorPageKey === undefined || !load) {
      return builtInErrorResponse(status, cause)
    }
    try {
      const page = await load()
      const handler = findExportedFunction(page, "GET")
      if (!handler) {
        throw new Error(`The error page ${errorPageKey} does not export GET`)
      }
      const context: ErrorHandlerContext = { request, params: {}, status, cause }
      const result: HandlerResult = await handler(context)
      if (isErrorResult(result)) {
        return builtInErrorResponse(status, cause)
      }
      const resultWithStatus =
        result instanceof Response ? result : { ...result, options: { status, ...result.options } }
      return await respond(request, errorPageKey, page, resultWithStatus)
    } catch (errorPageError) {
      console.error(errorPageError)
      return builtInErrorResponse(500, cause ?? toError(errorPageError))
    }
  }

  const handle = async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url)
    if (!isDecodablePath(pathname)) {
      return renderErrorPage(request, 400, undefined)
    }
    const match = findPage(pathname)
    if (!match) {
      return renderErrorPage(request, 404, undefined)
    }
    const page = await match.value.load()
    const handler = findHandler(page, request.method)
    if (!handler) {
      return request.method === "OPTIONS"
        ? new Response(null, { status: 204, headers: { Allow: allowedMethods(page) } })
        : withHeader(await renderErrorPage(request, 405, undefined), "Allow", allowedMethods(page))
    }
    const result = await handler({ request, params: match.params })
    if (isErrorResult(result)) {
      return renderErrorPage(request, result.status, undefined)
    }
    return await respond(request, match.value.key, page, result)
  }

  const respondTo = async (request: Request): Promise<Response> => {
    try {
      return await handle(request)
    } catch (thrown) {
      console.error(thrown)
      return renderErrorPage(request, 500, toError(thrown))
    }
  }

  const fetch = async (request: Request): Promise<Response> => {
    const response = await respondTo(request)
    return request.method === "HEAD" ? withoutBody(response) : response
  }

  return { fetch }
}
