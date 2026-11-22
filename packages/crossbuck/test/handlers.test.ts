import { describe, expect, test } from "vitest"
import { json, redirect, type HandlerContext } from "../src/index.js"
import { createTestApp, page } from "./helpers.js"

const request = createTestApp({
  "/pages/old.tsx": page({ GET: () => redirect("/new") }),
  "/pages/moved.tsx": page({ GET: () => redirect("/new", 301) }),
  "/pages/search.tsx": page({
    QUERY: async ({ request }: HandlerContext) => json({ method: request.method, body: await request.text() }),
  }),
  "/pages/raw.tsx": page({
    GET: () => new Response("raw", { status: 418, headers: { "Content-Type": "text/plain" } }),
    POST: async ({ request }: HandlerContext) => json(await request.json(), { status: 201 }),
  }),
})

describe("ハンドラ", () => {
  test("Responseはそのまま返す", async () => {
    const response = await request("/raw")
    expect(response.status).toBe(418)
    expect(await response.text()).toBe("raw")
  })

  test("redirect()は省略すると303、指定すればそのステータスを使う", async () => {
    const response = await request("/old")
    expect(response.status).toBe(303)
    expect(response.headers.get("Location")).toBe("/new")
    expect((await request("/moved")).status).toBe(301)
  })

  test("HTTPメソッドと同じ名前のハンドラを呼ぶ", async () => {
    const response = await request("/raw", { method: "POST", body: JSON.stringify({ name: "crossbuck" }) })
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ name: "crossbuck" })
  })

  test("QUERYメソッドはボディを受け取れる", async () => {
    const response = await request("/search", { method: "QUERY", body: "keyword" })
    expect(await response.json()).toEqual({ method: "QUERY", body: "keyword" })
  })

  test("ハンドラのないメソッドは405", async () => {
    expect((await request("/search")).status).toBe(405)
    expect((await request("/raw", { method: "DELETE" })).status).toBe(405)
    expect((await request("/raw", { method: "OPTIONS" })).status).toBe(405)
  })
})
