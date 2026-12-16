import { Hono } from "hono";
import { createElement } from "react";
import { describe, expect, test } from "vitest";
import {
  createApp,
  crossbuckNotFoundHandler,
  json,
  render,
  type ErrorHandlerContext,
  type HandlerContext,
} from "crossbuck";
import { page } from "../helpers/app.js";
import { TestDocument } from "../helpers/document.js";
import { parseHtml } from "../helpers/html.js";

type AppEnv = { Variables: { user: string } };

const ErrorPage = ({ status }: { status: number }) => createElement("h1", null, `error ${status}`);

const createBlogApp = () =>
  createApp(
    {
      "/pages/index.tsx": page({ GET: () => json({ name: "index" }) }),
      "/pages/posts/[id].tsx": page<AppEnv>({
        GET: ({ params, c }: HandlerContext<AppEnv>) => json({ id: params.id, user: c.var.user }),
      }),
      "/errors/error.tsx": page({
        GET: ({ status }: ErrorHandlerContext) => render(ErrorPage, { status }),
        components: { ErrorPage },
      }),
    },
    { root: "/pages", error: "/errors/error.tsx", document: TestDocument },
  );

const createParentApp = () => {
  const blog = createBlogApp();
  const parent = new Hono<AppEnv>();
  parent.use(async (c, next) => {
    c.set("user", "alice");
    await next();
  });
  parent.get("/parent-throws", () => {
    throw new Error("parent failed");
  });
  parent.route("/blog", blog);
  parent.notFound(crossbuckNotFoundHandler(blog));
  return parent;
};

const request = (path: string) => createParentApp().request(path);

const headingOf = async (response: Response) => parseHtml(await response.text()).querySelector("h1")?.textContent;

describe("Honoのappに載せる", () => {
  test("載せたパスの下でページが受け、ハンドラはHonoのContextを受け取る", async () => {
    expect(await (await request("/blog/posts/1")).json()).toEqual({ id: "1", user: "alice" });
    expect(await (await request("/blog")).json()).toEqual({ name: "index" });
    expect(await (await request("/blog/")).json()).toEqual({ name: "index" });
  });

  test("載せたパスの外はページが受けない", async () => {
    expect((await request("/posts/1")).status).toBe(404);
  });

  test("crossbuckNotFoundHandlerを親のnotFoundに渡すと、どこにも一致しない404でエラー画面を表示する", async () => {
    const response = await request("/nope");
    expect(response.status).toBe(404);
    expect(await headingOf(response)).toBe("error 404");
  });

  test("親のルートの例外は、Crossbuckのエラー画面にしない", async () => {
    const response = await request("/parent-throws");
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Internal Server Error");
  });
});
