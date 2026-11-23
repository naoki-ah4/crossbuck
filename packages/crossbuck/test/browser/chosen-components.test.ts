import { afterEach, describe, expect, inject, test, vi } from "vitest"
import { commands } from "vitest/browser"

const appUrl = inject("appUrl")

afterEach(async () => {
  await commands.closeTab()
})

describe("実行時に選ぶページとレイアウト", () => {
  test.each([
    ["/chosen-layout", "main > h1", "div[data-layout=plain]"],
    ["/chosen-layout?plain", "div[data-layout=plain] > h1", "main"],
    ["/chosen-page", "main > section[data-page=a]", "section[data-page=b]"],
    ["/chosen-page?b", "main > section[data-page=b]", "section[data-page=a]"],
  ])("%sで選んだコンポーネントだけを描画し、エラーなく操作できる", async (path, chosen, other) => {
    await commands.openTab(`${appUrl}${path}`)
    expect(await commands.countInTab(chosen)).toBe(1)
    expect(await commands.countInTab(other)).toBe(0)
    await commands.clickInTab("button")
    await vi.waitFor(async () => expect(await commands.textInTab("button")).toBe("1"))
    expect(await commands.errorsInTab()).toEqual([])
  })
})
