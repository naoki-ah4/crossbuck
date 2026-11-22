import { createApp, type AppOptions, type ErrorHandler, type Handler, type HttpMethod, type PageLoaders } from "crossbuck"
import { componentsExportName } from "../../src/page-module.js"

export type TestPage = Partial<Record<Exclude<HttpMethod, "GET"> | "ALL", Handler>> & {
  /** ページのGETか、エラー画面のGET */
  GET?: Handler | ErrorHandler
  /** render()に渡すコンポーネントとレイアウト。本来はViteのプラグインがページに登録する */
  components?: Record<string, object>
}

export const page =
  ({ components, ...handlers }: TestPage) =>
  async (): Promise<object> =>
    components ? { ...handlers, [componentsExportName]: components } : handlers

export const createTestApp = (pages: PageLoaders<object>, options: Partial<AppOptions> = {}) => {
  const app = createApp(pages, { root: "/pages", ...options })
  return (path: string, init?: RequestInit) => app.fetch(new Request(`http://localhost${path}`, init))
}
