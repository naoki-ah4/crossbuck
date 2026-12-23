import { createElement } from "react";
import { setCookie } from "hono/cookie";
import { describe, expect, test } from "vitest";
import {
  error,
  json,
  redirect,
  render,
  type ErrorHandlerContext,
  type HandlerContext,
  type HandlerResult,
} from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";

const CookiePage = () => createElement("h1", null, "cookie");

const ErrorPage = ({ status }: { status: number }) => createElement("h1", null, `error ${status}`);

const withCookie =
  (result: () => HandlerResult) =>
  ({ c }: HandlerContext) => {
    setCookie(c, "a", "1");
    c.header("X-T", "1");
    return result();
  };

const pages = {
  "/pages/render.tsx": page({ GET: withCookie(() => render(CookiePage, {})), components: { CookiePage } }),
  "/pages/render-with-headers.tsx": page({
    GET: withCookie(() => render(CookiePage, {}, { headers: { "X-T": "from-render" } })),
    components: { CookiePage },
  }),
  "/pages/redirect.tsx": page({ POST: withCookie(() => redirect("/")) }),
  "/pages/json.tsx": page({ GET: withCookie(() => json({ ok: true }, { status: 201 })) }),
  "/pages/error.tsx": page({ GET: withCookie(() => error(403)) }),
  "/pages/raw.tsx": page({ GET: withCookie(() => new Response("raw")) }),
  "/pages/json-with-init.tsx": page({
    GET: withCookie(() => json({ ok: true }, { headers: { "X-T": "from-json", "Set-Cookie": "b=2" } })),
  }),
  "/pages/throw.tsx": page({
    GET: withCookie(() => {
      throw new Error("failed");
    }),
  }),
  "/pages/vary.tsx": page({
    GET: ({ c }: HandlerContext) => {
      c.header("Vary", "Cookie");
      return render(CookiePage, {});
    },
    components: { CookiePage },
  }),
};

const errorPage = page({
  GET: ({ status }: ErrorHandlerContext) => render(ErrorPage, { status }),
  components: { ErrorPage },
});

const request = createTestApp({ ...pages, "/errors/error.tsx": errorPage }, { error: "/errors/error.tsx" });

const requestWithoutErrorPage = createTestApp(pages);

const expectContextHeaders = (response: Response) => {
  expect(response.headers.getSetCookie()).toEqual(["a=1; Path=/"]);
  expect(response.headers.get("X-T")).toBe("1");
};

describe("c.header() と setCookie() で設定したヘッダー", () => {
  test("render() の応答に入る", async () => {
    const response = await request("/render");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expectContextHeaders(response);
  });

  test("<Link> での遷移の応答に入る", async () => {
    const response = await request("/render", { headers: { "X-Crossbuck-Navigation": "1" } });
    expect(response.headers.get("X-Crossbuck-Navigation")).toBe("1");
    expectContextHeaders(response);
  });

  test("render() の headers に同じ名前があれば、そちらを使う", async () => {
    const response = await request("/render-with-headers");
    expect(response.headers.get("X-T")).toBe("from-render");
  });

  test("redirect() の応答に入る", async () => {
    const response = await request("/redirect", { method: "POST" });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/");
    expectContextHeaders(response);
  });

  test("json() の応答に入る", async () => {
    const response = await request("/json");
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    expectContextHeaders(response);
  });

  test("error() で出すエラー画面の応答に入る", async () => {
    const response = await request("/error");
    expect(response.status).toBe(403);
    expectContextHeaders(response);
  });

  test("error() で出す組み込みのエラー画面の応答に入る", async () => {
    const response = await requestWithoutErrorPage("/error");
    expect(response.status).toBe(403);
    expectContextHeaders(response);
  });

  test("json() の init に同じ名前があれば、そちらを使う。Set-Cookie は両方入る", async () => {
    const response = await request("/json-with-init");
    expect(response.headers.get("X-T")).toBe("from-json");
    expect(response.headers.getSetCookie()).toEqual(["a=1; Path=/", "b=2"]);
  });

  test("ハンドラで例外が起きたときのエラー画面の応答に入る", async () => {
    const response = await request("/throw");
    expect(response.status).toBe(500);
    expectContextHeaders(response);
  });

  test("Vary は render() の応答で Crossbuck が付ける値と両方入る", async () => {
    const response = await request("/vary");
    expect(response.headers.get("Vary")).toBe("Cookie, X-Crossbuck-Navigation");
  });

  test("ハンドラが自分で作った Response には入らない", async () => {
    const response = await request("/raw");
    expect(await response.text()).toBe("raw");
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(response.headers.get("X-T")).toBeNull();
  });
});
