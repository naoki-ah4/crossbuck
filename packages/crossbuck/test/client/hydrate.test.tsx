import { useState, type ReactNode } from "react"
import { describe, expect, test, vi } from "vitest"
import { hydrate } from "crossbuck/client"
import { render } from "crossbuck"
import { page } from "../helpers/app.js"
import { createClientTest } from "../helpers/client.js"
import { errorMessageOf } from "../helpers/errors.js"

const MainLayout = ({ children }: { children: ReactNode }) => <main>{children}</main>

const CounterPage = ({ label }: { label: string }) => {
  const [count, setCount] = useState(0)
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {label}: {count}
    </button>
  )
}

const pages = {
  "/pages/index.tsx": page({
    GET: () => render(CounterPage, { label: "<count>" }, { layout: MainLayout }),
    components: { CounterPage, MainLayout },
  }),
  "/pages/included.tsx": page({
    GET: () => render(CounterPage, { label: "included" }, { layout: MainLayout }),
    include: [MainLayout, CounterPage],
  }),
}

const { open, loadServerHtml } = createClientTest(pages)

const button = () => document.querySelector("button")

describe("hydrate", () => {
  test("サーバーで描画したDOMをそのまま使い、警告を出さずに操作できるようにする", async () => {
    const consoleError = vi.spyOn(console, "error")
    await loadServerHtml("/")
    const serverButton = button()
    await hydrate(pages, { root: "/pages" })
    serverButton?.click()
    await vi.waitFor(() => expect(button()?.textContent).toBe("<count>: 1"))
    expect(button()).toBe(serverButton)
    expect(consoleError).not.toHaveBeenCalled()
  })

  test("includeに並べたコンポーネントとレイアウトで、ハイドレートする", async () => {
    await open("/included")
    expect(document.querySelector("main > button")?.textContent).toBe("included: 0")
    button()?.click()
    await vi.waitFor(() => expect(button()?.textContent).toBe("included: 1"))
  })

  test.each([
    ["形が違うJSON", '{"page":1}'],
    ["JSONとして読めない", "{not json"],
    ["空", ""],
  ])("ページデータが%sならエラーにする", async (_, content) => {
    await loadServerHtml("/")
    const pageData = document.getElementById("__crossbuck")
    if (!pageData) {
      throw new Error("#__crossbuck is not rendered")
    }
    pageData.textContent = content
    expect(await errorMessageOf(() => hydrate(pages, { root: "/pages" }))).toContain("#__crossbuck")
  })

  test("ページデータの要素がなければエラーにする", async () => {
    await loadServerHtml("/")
    document.getElementById("__crossbuck")?.remove()
    expect(await errorMessageOf(() => hydrate(pages, { root: "/pages" }))).toContain("#__crossbuck")
  })

  test("hydrate()に渡したページにないならエラーにする", async () => {
    const message = await errorMessageOf(() => open("/", {}))
    expect(message).toContain("/pages/index.tsx")
    expect(message).toContain("hydrate()")
  })

  test("ページにページのコンポーネントが見つからなければエラーにする", async () => {
    const pagesWithoutPage = { "/pages/index.tsx": page({ components: { MainLayout } }) }
    const message = await errorMessageOf(() => open("/", pagesWithoutPage))
    expect(message).toContain("CounterPage")
    expect(message).toContain("/pages/index.tsx")
  })

  test("ページにレイアウトが見つからなければエラーにする", async () => {
    const pagesWithoutLayout = { "/pages/index.tsx": page({ components: { CounterPage } }) }
    const message = await errorMessageOf(() => open("/", pagesWithoutLayout))
    expect(message).toContain("MainLayout")
    expect(message).toContain("/pages/index.tsx")
  })
})
