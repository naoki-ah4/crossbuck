import { createElement, type ComponentType, type ReactElement, type ReactNode } from "react"

export type Layout = ComponentType<{ children: ReactNode }>

export type RenderOptions = {
  layout?: Layout
  status?: number
  headers?: HeadersInit
}

export type RenderResult = {
  readonly kind: "render"
  readonly component: object
  readonly element: ReactElement
  readonly props: object
  readonly options: RenderOptions
}

export type NotFoundResult = {
  readonly kind: "notFound"
}

export type RedirectStatus = 301 | 302 | 303 | 307 | 308

export const render = <P extends object>(
  component: ComponentType<P>,
  props: P,
  options: RenderOptions = {},
): RenderResult => ({ kind: "render", component, element: createElement(component, props), props, options })

/** render()に名前で直接書かずに渡すコンポーネントとレイアウトを、ページファイルのトップレベルで並べる */
export const include = (..._components: readonly ComponentType<never>[]): void => undefined

export const redirect = (location: string, status: RedirectStatus = 303): Response =>
  new Response(null, { status, headers: { Location: location } })

export const json = <T>(data: T, init?: ResponseInit): Response => Response.json(data, init)

export const notFound = (): NotFoundResult => ({ kind: "notFound" })
