import { createElement, type ReactNode } from "react"
import { afterEach, describe, expect, test, vi } from "vitest"
import { render, type HandlerContext } from "../../src/index.js"
import { createTestApp, page } from "../helpers/app.js"

const MainLayout = ({ children }: { children: ReactNode }) => createElement("main", null, children)
const HomePage = ({ message }: { message: string }) => createElement("h1", null, message)

const request = createTestApp({
  "/pages/index.tsx": page({
    GET: () => render(HomePage, { message: "<hello>" }, { layout: MainLayout }),
    __crossbuckComponents: { HomePage, MainLayout },
  }),
  "/pages/created.tsx": page({
    GET: () => render(HomePage, { message: "created" }, { status: 201, headers: { "X-Custom": "yes" } }),
    __crossbuckComponents: { HomePage },
  }),
  "/pages/status/[code].tsx": page({
    GET: ({ params }: HandlerContext) => render(HomePage, { message: "error" }, { status: Number(params.code) }),
    __crossbuckComponents: { HomePage },
  }),
  "/pages/unregistered.tsx": page({
    GET: () => render(HomePage, { message: "" }),
  }),
  "/pages/unregistered-layout.tsx": page({
    GET: () => render(HomePage, { message: "" }, { layout: MainLayout }),
    __crossbuckComponents: { HomePage },
  }),
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("render()の描画", () => {
  test("レイアウトで包んだHTMLを返す", async () => {
    const response = await request("/")
    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8")
    expect(response.headers.get("Vary")).toBe("X-Crossbuck-Navigation")
    expect(await response.text()).toContain('<div id="root"><main><h1>&lt;hello&gt;</h1></main></div>')
  })

  test("ブラウザの入口のscriptを入れる", async () => {
    expect(await (await request("/")).text()).toContain('<script type="module" src="/client.ts"></script>')
  })

  test("ページデータを埋め込み、<をエスケープする", async () => {
    expect(await (await request("/")).text()).toContain(
      '<script type="application/json" id="__crossbuck">' +
        '{"page":"/pages/index.tsx","component":"HomePage","layout":"MainLayout","props":{"message":"\\u003chello>"}}' +
        "</script>",
    )
  })

  test("statusとheadersを使う", async () => {
    const response = await request("/created")
    expect(response.status).toBe(201)
    expect(response.headers.get("X-Custom")).toBe("yes")
  })

  test.each([404, 422, 500, 503])("render()のstatusに %d を指定すれば、そのステータスでHTMLを返す", async (status) => {
    const response = await request(`/status/${status}`)
    expect(response.status).toBe(status)
    expect(await response.text()).toContain("<h1>error</h1>")
  })

  test("ブラウザで特定できないコンポーネントは500にし、ページの場所をログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
    expect((await request("/unregistered")).status).toBe(500)
    expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("/pages/unregistered.tsx") }))
  })

  test("ブラウザで特定できないレイアウトは500にし、レイアウトだとログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
    expect((await request("/unregistered-layout")).status).toBe(500)
    expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("layout passed to render()") }))
  })
})
