import { render, type HandlerContext } from "crossbuck"
import { useState } from "react"
import { MainLayout } from "../layouts/main"

const Counter = () => {
  const [count, setCount] = useState(0)
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {count}
    </button>
  )
}

const APage = () => (
  <section data-page="a">
    <h1>page a</h1>
    <Counter />
  </section>
)

const BPage = () => (
  <section data-page="b">
    <h1>page b</h1>
    <Counter />
  </section>
)

export const include = [APage, BPage]

const choosePage = (request: Request) => (new URL(request.url).searchParams.has("b") ? BPage : APage)

export const GET = ({ request }: HandlerContext) => render(choosePage(request), {}, { layout: MainLayout })
