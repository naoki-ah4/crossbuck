import { createElement } from "react";
import { HTTPException } from "hono/http-exception";
import { afterEach, describe, expect, test, vi } from "vitest";
import { error, json, render, type ErrorHandlerContext, type HandlerContext } from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";
import { errorMessageOf } from "../helpers/errors.js";
import { embeddedPageData, parseHtml } from "../helpers/html.js";
import { readPageData } from "../helpers/page-data.js";

const ErrorPage = ({ status, message }: { status: number; message: string }) =>
  createElement("h1", null, `error ${status}: ${message}`);

const UserPage = ({ id }: { id: string }) => createElement("p", null, id);

const userPages = {
  "/pages/users/[id].tsx": page({
    GET: ({ params }: HandlerContext) =>
      params.id === "missing" ? error(404) : render(UserPage, { id: params.id ?? "" }),
    components: { UserPage },
  }),
  "/pages/forbidden.tsx": page({ GET: () => error(403) }),
  "/pages/teapot.tsx": page({ GET: () => error(418) }),
  "/pages/throws.tsx": page({
    GET: () => {
      throw new Error("handler failed");
    },
  }),
  "/pages/get-only.tsx": page({ GET: () => json({ ok: true }) }),
  "/pages/http-exception.tsx": page({
    GET: () => {
      throw new HTTPException(401);
    },
  }),
  "/pages/http-exception-response.tsx": page({
    GET: () => {
      throw new HTTPException(401, { res: new Response("custom", { status: 401 }) });
    },
  }),
};

const errorPage = page({
  GET: ({ status, cause }: ErrorHandlerContext) => render(ErrorPage, { status, message: cause?.message ?? "none" }),
  components: { ErrorPage },
});

const request = createTestApp({ ...userPages, "/errors/error.tsx": errorPage }, { error: "/errors/error.tsx" });

const requestWithoutErrorPage = createTestApp(userPages);

const headingOf = async (response: Response) => parseHtml(await response.text()).querySelector("h1")?.textContent;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("エラー画面", () => {
  test.each([
    ["どのページにも一致しない", "/nope", {}, 404],
    ["メソッドのハンドラがない", "/get-only", { method: "POST" }, 405],
    ["ハンドラがerror(404)を返した", "/users/missing", {}, 404],
    ["ハンドラがerror(403)を返した", "/forbidden", {}, 403],
    ["ハンドラがHTTPExceptionを投げた", "/http-exception", {}, 401],
  ])("%sときは、そのステータスでエラー画面を表示する", async (_, path, init, status) => {
    const response = await request(path, init);
    expect(response.status).toBe(status);
    expect(await headingOf(response)).toBe(`error ${status}: none`);
  });

  test("HTTPExceptionにResponseを持たせたときは、そのResponseを返す", async () => {
    const response = await request("/http-exception-response");
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("custom");
  });

  test("ハンドラで例外が起きたときは、500とそのエラーをエラー画面に渡し、ログにも出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request("/throws");
    expect(response.status).toBe(500);
    expect(await headingOf(response)).toBe("error 500: handler failed");
    expect(consoleError).toHaveBeenCalled();
  });

  test("エラー画面がrender()でstatusを指定すれば、そちらを使う", async () => {
    const requestWithTeapot = createTestApp(
      {
        ...userPages,
        "/errors/error.tsx": page({
          GET: () => render(ErrorPage, { status: 418, message: "teapot" }, { status: 418 }),
          components: { ErrorPage },
        }),
      },
      { error: "/errors/error.tsx" },
    );
    expect((await requestWithTeapot("/nope")).status).toBe(418);
  });

  test("エラー画面にもページデータを埋め込み、ブラウザでハイドレートできるようにする", async () => {
    expect(embeddedPageData(parseHtml(await (await request("/nope")).text()))).toEqual({
      page: "/errors/error.tsx",
      component: "ErrorPage",
      props: { status: 404, message: "none" },
      documentProps: {},
    });
  });

  test("遷移のリクエストには、エラー画面のページデータをJSONで返す", async () => {
    const response = await request("/nope", { headers: { "X-Crossbuck-Navigation": "1" } });
    expect(response.status).toBe(404);
    expect(response.headers.get("X-Crossbuck-Navigation")).toBe("1");
    expect((await readPageData(response)).page).toBe("/errors/error.tsx");
  });

  test("エラー画面がResponseを返せば、そのまま返す", async () => {
    const requestWithResponse = createTestApp(
      {
        ...userPages,
        "/errors/error.tsx": page({ GET: ({ status }: ErrorHandlerContext) => json({ status }, { status }) }),
      },
      { error: "/errors/error.tsx" },
    );
    const response = await requestWithResponse("/nope");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: 404 });
  });

  test("エラー画面で例外が起きたら、Crossbuckのエラー画面を500で表示する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const requestWithBrokenErrorPage = createTestApp(
      {
        ...userPages,
        "/errors/error.tsx": page({
          GET: () => {
            throw new Error("error page failed");
          },
        }),
      },
      { error: "/errors/error.tsx" },
    );
    const response = await requestWithBrokenErrorPage("/nope");
    expect(response.status).toBe(500);
    expect(await headingOf(response)).toBe("500 Internal Server Error");
  });

  test("errorに渡したキーがpagesになければ、createAppでエラーにする", async () => {
    const message = await errorMessageOf(() => createTestApp(userPages, { error: "/errors/missing.tsx" }));
    expect(message).toContain("/errors/missing.tsx");
  });
});

describe("errorを指定しないとき", () => {
  test.each([
    ["/nope", {}, 404, "404 Not Found"],
    ["/get-only", { method: "POST" }, 405, "405 Method Not Allowed"],
    ["/users/missing", {}, 404, "404 Not Found"],
    ["/forbidden", {}, 403, "403 Forbidden"],
    ["/teapot", {}, 418, "418"],
  ])("%s はCrossbuckのエラー画面を表示する", async (path, init, status, heading) => {
    const response = await requestWithoutErrorPage(path, init);
    expect(response.status).toBe(status);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(await headingOf(response)).toBe(heading);
  });

  test("devでは、500のときにスタックトレースを表示する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DEV", true);
    const document = parseHtml(await (await requestWithoutErrorPage("/throws")).text());
    expect(document.querySelector("pre")?.textContent).toContain("handler failed");
  });

  test("本番では、500でもスタックトレースを表示しない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DEV", false);
    const document = parseHtml(await (await requestWithoutErrorPage("/throws")).text());
    expect(document.querySelector("pre")).toBeNull();
    expect(document.body.textContent).not.toContain("handler failed");
  });
});

describe("error()", () => {
  test.each([200, 399, 600, 404.5])("400から599の整数以外を渡すとエラーにする: %s", async (status) => {
    // 型では400から599しか渡せないので、JavaScriptから呼ばれたときの検査を確かめる
    const message = await errorMessageOf(() => {
      Reflect.apply(error, undefined, [status]);
    });
    expect(message).toContain(String(status));
  });
});
