import { fileURLToPath } from "node:url"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { createDevServer, type DevServer } from "../../src/dev.js"

const root = fileURLToPath(new URL("../fixtures/basic-app", import.meta.url))

const server: { current: DevServer | undefined } = { current: undefined }

beforeAll(async () => {
  server.current = await createDevServer({ root })
})

afterAll(async () => {
  await server.current?.close()
})

const request = async (path: string, init?: RequestInit) => {
  if (!server.current) {
    throw new Error("dev server is not running")
  }
  return server.current.fetch(new Request(`http://localhost${path}`, init))
}

const transformForClient = async (path: string) => {
  const result = await server.current?.vite.environments.client?.transformRequest(path)
  return result?.code ?? ""
}

describe("crossbuck dev", () => {
  test("server.tsのfetchでページを描画し、Viteのクライアントとclient.tsを読み込ませる", async () => {
    const response = await request("/users/42")
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).toContain("<h1>user <!-- -->42</h1>")
    expect(html).toContain('<script type="module" src="/@vite/client"></script>')
    expect(html).toContain('<script type="module" src="/client.ts"></script>')
  })

  test("遷移のリクエストにはページデータのJSONを返す", async () => {
    const response = await request("/users/42", { headers: { "X-Crossbuck-Navigation": "1" } })
    expect(await response.json()).toEqual({
      page: "/pages/users/[id].tsx",
      component: "UserPage",
      layout: "MainLayout",
      props: { name: "42" },
    })
  })

  test("ブラウザ向けのページからハンドラとサーバー専用のimportを取り除く", async () => {
    const code = await transformForClient("/pages/users/[id].tsx")
    expect(code).not.toMatch(/export const GET|findUserName|lib\/users|redirect/)
    expect(code).toContain("export const __crossbuckComponents = { UserPage, MainLayout };")
  })

  test("サーバー向けのページにはハンドラを残し、コンポーネントの一覧を足す", async () => {
    const result = await server.current?.vite.environments.ssr?.transformRequest("/pages/users/[id].tsx")
    expect(result?.code).toContain("findUserName")
    expect(result?.code).toContain("__crossbuckComponents")
  })
})
