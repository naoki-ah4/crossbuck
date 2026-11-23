import { render, type HandlerContext, type Layout } from "crossbuck"
import { useState, type ReactNode } from "react"
import { MainLayout } from "../layouts/main"

const PlainLayout = ({ children }: { children: ReactNode }) => <div data-layout="plain">{children}</div>

export const include = [MainLayout, PlainLayout]

const chooseLayout = (request: Request): Layout => (new URL(request.url).searchParams.has("plain") ? PlainLayout : MainLayout)

export const GET = ({ request }: HandlerContext) => render(ChosenLayoutPage, {}, { layout: chooseLayout(request) })

const ChosenLayoutPage = () => {
  const [count, setCount] = useState(0)
  return (
    <>
      <h1>chosen layout</h1>
      <button type="button" onClick={() => setCount(count + 1)}>
        {count}
      </button>
    </>
  )
}
