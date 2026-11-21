import type { ComponentType, ReactNode } from "react"

export type Layout = ComponentType<{ children: ReactNode }>

export type RenderOptions = {
  layout?: Layout
  status?: number
  headers?: HeadersInit
}

/** ハンドラが返す「このコンポーネントをこのpropsで描画する」という指示 */
export type RenderResult<P> = {
  readonly kind: "render"
  readonly component: ComponentType<P>
  readonly props: P
  readonly options: RenderOptions
}

export type HandlerContext = {
  request: Request
  params: Record<string, string>
}

export type HandlerResult = RenderResult<any> | Response

export function render<P>(
  component: ComponentType<P>,
  props: P,
  options: RenderOptions = {},
): RenderResult<P> {
  return { kind: "render", component, props, options }
}

export function redirect(location: string, status: 301 | 302 | 303 | 307 | 308 = 303): Response {
  return new Response(null, { status, headers: { Location: location } })
}

export function json(data: unknown, init?: ResponseInit): Response {
  return Response.json(data, init)
}
