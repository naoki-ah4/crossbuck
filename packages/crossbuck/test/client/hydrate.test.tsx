import { useState, type ReactNode } from "react"
import { describe, expect, test, vi } from "vitest"
import { hydrate } from "../../src/client.js"
import { render } from "../../src/index.js"
import { page } from "../helpers/app.js"
import { createClientTest } from "../helpers/client.js"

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
    __crossbuckComponents: { CounterPage, MainLayout },
  }),
}

const { open, loadServerHtml } = createClientTest(pages)

const button = () => document.querySelector("button")

describe("hydrate", () => {
  test("サーバーで描画したDOMをそのまま使い、警告を出さずに操作できるようにする", async () => {
    const consoleError = vi.spyOn(console, "error")
    await loadServerHtml("/")
    const serverButton = button()
    await hydrate(pages)
    serverButton?.click()
    await vi.waitFor(() => expect(button()?.textContent).toBe("<count>: 1"))
    expect(button()).toBe(serverButton)
    expect(consoleError).not.toHaveBeenCalled()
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
    await expect(hydrate(pages)).rejects.toThrow("The content of #__crossbuck is invalid")
  })

  test("ページデータの要素がなければエラーにする", async () => {
    await loadServerHtml("/")
    document.getElementById("__crossbuck")?.remove()
    await expect(hydrate(pages)).rejects.toThrow("The content of #__crossbuck is invalid")
  })

  test("client.tsのglobにないページならエラーにする", async () => {
    await expect(open("/", {})).rejects.toThrow("/pages/index.tsx is not included in the import.meta.glob of client.ts")
  })

  test("ページにページのコンポーネントが見つからなければエラーにする", async () => {
    const pagesWithoutPage = { "/pages/index.tsx": page({ __crossbuckComponents: { MainLayout } }) }
    await expect(open("/", pagesWithoutPage)).rejects.toThrow("Component CounterPage was not found in /pages/index.tsx")
  })

  test("ページにレイアウトが見つからなければエラーにする", async () => {
    const pagesWithoutLayout = { "/pages/index.tsx": page({ __crossbuckComponents: { CounterPage } }) }
    await expect(open("/", pagesWithoutLayout)).rejects.toThrow("Layout MainLayout was not found in /pages/index.tsx")
  })
})
