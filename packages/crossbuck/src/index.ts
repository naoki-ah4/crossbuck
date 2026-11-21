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

export type RedirectStatus = 301 | 302 | 303 | 307 | 308

export const render = <P>(
  component: ComponentType<P>,
  props: P,
  options: RenderOptions = {},
): RenderResult<P> => ({ kind: "render", component, props, options })

export const redirect = (location: string, status: RedirectStatus = 303): Response =>
  new Response(null, { status, headers: { Location: location } })

export const json = <T>(data: T, init?: ResponseInit): Response => Response.json(data, init)
