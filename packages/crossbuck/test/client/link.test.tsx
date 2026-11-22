import type { MouseEvent, ReactNode } from "react"
import { describe, expect, test, vi } from "vitest"
import { Link } from "../../src/client.js"
import { render } from "../../src/index.js"
import { page } from "../helpers/app.js"
import { createClientTest, settle } from "../helpers/client.js"

const preventBeforeLink = (event: MouseEvent<HTMLAnchorElement>) => event.preventDefault()

const LinksPage = ({ label }: { label: string }): ReactNode => (
  <nav>
    <h1>{label}</h1>
    <Link href="/next" id="plain">
      next
    </Link>
    <Link href="/next" id="blank" target="_blank">
      blank
    </Link>
    <Link href="/next" id="self" target="_self">
      self
    </Link>
    <Link href="/next" id="download" download>
      download
    </Link>
    <Link href="https://example.com/next" id="external">
      external
    </Link>
    <Link href="#section" id="hash">
      hash
    </Link>
    <Link href="/next" id="prevented" onClick={preventBeforeLink}>
      prevented
    </Link>
  </nav>
)

const { open, navigationRequests, requests } = createClientTest({
  "/pages/index.tsx": page({
    GET: () => render(LinksPage, { label: "index" }),
    __crossbuckComponents: { LinksPage },
  }),
  "/pages/next.tsx": page({
    GET: () => render(LinksPage, { label: "next" }),
    __crossbuckComponents: { LinksPage },
  }),
})

type ClickResult = {
  defaultPrevented: boolean
}

const click = async (id: string, init: MouseEventInit = {}): Promise<ClickResult> => {
  const link = document.getElementById(id)
  if (!link) {
    throw new Error(`#${id} is not rendered`)
  }
  const result: { defaultPrevented: boolean | undefined } = { defaultPrevented: undefined }
  const recordAndStopBrowserNavigation = (event: Event) => {
    result.defaultPrevented = event.defaultPrevented
    event.preventDefault()
  }
  document.addEventListener("click", recordAndStopBrowserNavigation, { once: true })
  link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }))
  await settle()
  if (result.defaultPrevented === undefined) {
    throw new Error(`the click on #${id} did not reach the document`)
  }
  return { defaultPrevented: result.defaultPrevented }
}

describe("Link", () => {
  test("普通の左クリックはブラウザの遷移を止めて、Crossbuckが遷移する", async () => {
    await open("/")
    expect(await click("plain")).toEqual({ defaultPrevented: true })
    await vi.waitFor(() => expect(document.querySelector("h1")?.textContent).toBe("next"))
    expect(navigationRequests()).toEqual(["/next"])
  })

  test("target=_selfはCrossbuckが遷移する", async () => {
    await open("/")
    expect(await click("self")).toEqual({ defaultPrevented: true })
    expect(navigationRequests()).toEqual(["/next"])
  })

  test.each([
    ["metaKey", { metaKey: true }],
    ["ctrlKey", { ctrlKey: true }],
    ["shiftKey", { shiftKey: true }],
    ["altKey", { altKey: true }],
    ["中ボタン", { button: 1 }],
  ])("%sを押したクリックはブラウザに任せる", async (_, init) => {
    await open("/")
    expect(await click("plain", init)).toEqual({ defaultPrevented: false })
    expect(requests()).toEqual([])
  })

  test.each([
    ["target=_blank", "blank"],
    ["download", "download"],
    ["別のオリジン", "external"],
    ["同じページの#だけのリンク", "hash"],
  ])("%sはブラウザに任せる", async (_, id) => {
    await open("/")
    expect(await click(id)).toEqual({ defaultPrevented: false })
    expect(requests()).toEqual([])
  })

  test("onClickでpreventDefaultしたら遷移しない", async () => {
    await open("/")
    expect(await click("prevented")).toEqual({ defaultPrevented: true })
    expect(requests()).toEqual([])
  })
})
