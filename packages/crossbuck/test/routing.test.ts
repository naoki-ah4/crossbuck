import { describe, expect, test } from "vitest"
import { json, type HandlerContext } from "../src/index.js"
import { createTestApp, page } from "./helpers.js"

const echoRoute = (name: string) => page({ GET: ({ params }: HandlerContext) => json({ name, params }) })

const request = createTestApp({
  "/pages/index.tsx": echoRoute("index"),
  "/pages/users/index.tsx": echoRoute("users/index"),
  "/pages/users/new.tsx": echoRoute("users/new"),
  "/pages/users/[id].tsx": echoRoute("users/[id]"),
  "/pages/users/[id]/posts/[postId].tsx": echoRoute("users/[id]/posts/[postId]"),
  "/pages/docs/guide.jsx": echoRoute("docs/guide"),
})

const routeOf = async (path: string) => (await request(path)).json()

describe("ルーティング", () => {
  test.each([
    ["/", "index", {}],
    ["/users", "users/index", {}],
    ["/users/", "users/index", {}],
    ["/users/42", "users/[id]", { id: "42" }],
    ["/users/42/posts/7", "users/[id]/posts/[postId]", { id: "42", postId: "7" }],
    ["/docs/guide", "docs/guide", {}],
  ])("%s は %s が受ける", async (path, name, params) => {
    expect(await routeOf(path)).toEqual({ name, params })
  })

  test("静的なルートは動的なルートより優先する", async () => {
    expect((await routeOf("/users/new")).name).toBe("users/new")
  })

  test("paramsはデコードする", async () => {
    expect((await routeOf("/users/%E5%A4%AA%E9%83%8E")).params).toEqual({ id: "太郎" })
  })

  test("どのページにも一致しなければ404", async () => {
    expect((await request("/nope")).status).toBe(404)
    expect((await request("/users/42/posts")).status).toBe(404)
  })
})
