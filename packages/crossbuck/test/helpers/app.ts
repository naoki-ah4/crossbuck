import { createApp, type Handler, type HttpMethod, type PageLoaders } from "crossbuck"
import { componentsExportName } from "../../src/page-module.js"

export type TestPage = Partial<Record<HttpMethod | "ALL", Handler>> & {
  /** render()に渡すコンポーネントとレイアウト。本来はViteのプラグインがページに登録する */
  components?: Record<string, object>
}

export const page =
  ({ components, ...handlers }: TestPage) =>
  async (): Promise<object> =>
    components ? { ...handlers, [componentsExportName]: components } : handlers

export const createTestApp = (pages: PageLoaders<object>) => {
  const app = createApp(pages)
  return (path: string, init?: RequestInit) => app.fetch(new Request(`http://localhost${path}`, init))
}
