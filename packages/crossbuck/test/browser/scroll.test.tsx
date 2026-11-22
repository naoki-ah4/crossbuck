import { describe, expect, test, vi } from "vitest"
import { navigate } from "../../src/client.js"
import { render, type HandlerContext } from "../../src/index.js"
import { page } from "../helpers/app.js"
import { createClientTest } from "../helpers/client.js"

const TallPage = ({ id }: { id: string }) => (
  <article>
    <h1>tall {id}</h1>
    <div style={{ height: "5000px" }} />
  </article>
)

const { open } = createClientTest({
  "/pages/tall/[id].tsx": page({
    GET: ({ params }: HandlerContext) => render(TallPage, { id: params.id ?? "" }),
    __crossbuckComponents: { TallPage },
  }),
})

const heading = () => document.querySelector("h1")?.textContent

describe("スクロール", () => {
  test("遷移したら一番上を表示する", async () => {
    await open("/tall/1")
    window.scrollTo(0, 1200)
    await navigate("/tall/2")
    expect(heading()).toBe("tall 2")
    expect(window.scrollY).toBe(0)
  })

  test("戻ったら、離れたときの位置を表示する", async () => {
    await open("/tall/1")
    window.scrollTo(0, 1200)
    await navigate("/tall/2")
    window.scrollTo(0, 300)
    history.back()
    await vi.waitFor(() => expect(heading()).toBe("tall 1"))
    await vi.waitFor(() => expect(window.scrollY).toBe(1200))
  })
})
