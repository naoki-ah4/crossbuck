import { createApp, type PageLoaders } from "../../src/index.js"

export const createTestApp = (pages: PageLoaders<object>) => {
  const app = createApp(pages)
  return (path: string, init?: RequestInit) => app.fetch(new Request(`http://localhost${path}`, init))
}

export const page =
  <M extends object>(module: M) =>
  async () =>
    module
