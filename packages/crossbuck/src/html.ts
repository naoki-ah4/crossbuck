import { createElement } from "react"
import { renderToReadableStream } from "react-dom/server"
import type { RenderResult } from "./render.js"

const documentHead = '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root">'
const documentTail = "</div></body></html>"

const wrapStream = (body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> => {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start: async (controller) => {
      controller.enqueue(encoder.encode(documentHead))
      for await (const chunk of body) {
        controller.enqueue(chunk)
      }
      controller.enqueue(encoder.encode(documentTail))
      controller.close()
    },
  })
}

export const renderToResponse = async (result: RenderResult): Promise<Response> => {
  const { layout, status = 200, headers } = result.options
  const element = layout ? createElement(layout, null, result.element) : result.element
  const body = await renderToReadableStream(element)
  const responseHeaders = new Headers(headers)
  if (!responseHeaders.has("Content-Type")) {
    responseHeaders.set("Content-Type", "text/html; charset=utf-8")
  }
  return new Response(wrapStream(body), { status, headers: responseHeaders })
}
