import { createElement, type ReactNode } from "react"
import { describe, expect, test } from "vitest"
import { render } from "../src/index.js"
import { createTestApp, page } from "./helpers.js"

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
  "/pages/unregistered.tsx": page({
    GET: () => render(HomePage, { message: "" }),
  }),
  "/pages/unregistered-layout.tsx": page({
    GET: () => render(HomePage, { message: "" }, { layout: MainLayout }),
    __crossbuckComponents: { HomePage },
  }),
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

  test("ブラウザで特定できないコンポーネントやレイアウトはエラーにする", async () => {
    await expect(request("/unregistered")).rejects.toThrow("/pages/unregistered.tsx")
    await expect(request("/unregistered-layout")).rejects.toThrow("レイアウト")
  })
})
