import { createElement, Fragment, type ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  createApp,
  error,
  render,
  type DocumentProps,
  type DocumentPropsContext,
  type ErrorHandlerContext,
} from "crossbuck";
import { page } from "../helpers/app.js";
import { LangDocument } from "../helpers/document.js";
import { errorMessageOf } from "../helpers/errors.js";
import { embeddedPageData, parseHtml } from "../helpers/html.js";
import { readPageData } from "../helpers/page-data.js";

const HomePage = ({ message }: { message: string }) =>
  createElement(
    Fragment,
    null,
    createElement("title", null, "home title"),
    createElement("meta", { name: "description", content: "home description" }),
    createElement("h1", null, message),
  );

const MainLayout = ({ children }: { children: ReactNode }) => createElement("main", null, children);

const ErrorPage = ({ status }: { status: number }) => createElement("h1", null, `error ${status}`);

const pages = {
  "/pages/index.tsx": page({
    GET: () => render(HomePage, { message: "home" }, { layout: MainLayout }),
    components: { HomePage, MainLayout },
  }),
  "/pages/missing.tsx": page({ GET: () => error(404) }),
  "/pages/throws.tsx": page({
    GET: () => {
      throw new Error("handler failed");
    },
  }),
  "/pages/get-only.tsx": page({ GET: () => render(HomePage, { message: "" }), components: { HomePage } }),
};

const errorPage = page({
  GET: ({ status }: ErrorHandlerContext) => render(ErrorPage, { status }),
  components: { ErrorPage },
});

const langOf = ({ request }: DocumentPropsContext) => ({ lang: new URL(request.url).searchParams.get("lang") ?? "ja" });

const requester =
  (app: { fetch: (request: Request) => Response | Promise<Response> }) => (path: string, init?: RequestInit) =>
    app.fetch(new Request(`http://localhost${path}`, init));

const request = requester(createApp(pages, { root: "/pages", document: LangDocument, documentProps: langOf }));

const requestWithErrorPage = requester(
  createApp(
    { ...pages, "/errors/error.tsx": errorPage },
    { root: "/pages", error: "/errors/error.tsx", document: LangDocument, documentProps: langOf },
  ),
);

const documentOf = async (response: Response | Promise<Response>) => parseHtml(await (await response).text());

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Document", () => {
  test("Documentの<html>、<head>、<body>でページを包み、childrenにレイアウトとページを描画する", async () => {
    const response = await request("/");
    const html = await response.text();
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    const document = parseHtml(html);
    expect(document.documentElement.getAttribute("lang")).toBe("ja");
    expect(document.body.dataset.lang).toBe("ja");
    expect(document.querySelector("body > main > h1")?.textContent).toBe("home");
  });

  test("documentPropsでリクエストごとにDocumentのpropsを決める", async () => {
    const document = await documentOf(request("/?lang=en"));
    expect(document.documentElement.getAttribute("lang")).toBe("en");
  });

  test("documentPropsが決めたpropsを、ページデータでブラウザに渡す", async () => {
    expect(embeddedPageData(await documentOf(request("/?lang=en"))).documentProps).toEqual({ lang: "en" });
    const response = await request("/?lang=en", { headers: { "X-Crossbuck-Navigation": "1" } });
    expect((await readPageData(response)).documentProps).toEqual({ lang: "en" });
  });

  test("ページに書いた<title>と<meta>を<head>に出す", async () => {
    const document = await documentOf(request("/"));
    expect(document.querySelector("head > title")?.textContent).toBe("home title");
    expect(document.querySelector('head > meta[name="description"]')?.getAttribute("content")).toBe("home description");
    expect(document.querySelector("body title")).toBeNull();
  });

  test("documentPropsを省略すると、Documentにはchildren以外のpropsを渡さない", async () => {
    const receivedProps: string[][] = [];
    const RecordingDocument = (props: DocumentProps) => {
      receivedProps.push(Object.keys(props));
      return createElement("html", null, createElement("body", null, props.children));
    };
    const app = createApp(pages, { root: "/pages", document: RecordingDocument });
    const response = await requester(app)("/");
    expect(embeddedPageData(parseHtml(await response.text())).documentProps).toEqual({});
    expect(receivedProps).toEqual([["children"]]);
  });

  test("documentPropsにはリクエストとHonoのContextを渡す", async () => {
    const documentProps = vi.fn(({ request, c }: DocumentPropsContext) => ({
      lang: c.req.path + new URL(request.url).search,
    }));
    const app = createApp(pages, { root: "/pages", document: LangDocument, documentProps });
    const document = await documentOf(requester(app)("/?a=1"));
    expect(document.documentElement.getAttribute("lang")).toBe("/?a=1");
    expect(documentProps).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["documentを渡さない", { root: "/pages" }],
    ["documentに関数でないものを渡す", { root: "/pages", document: "Document" }],
  ])("%sとエラーにする", async (_, options) => {
    // 型ではdocumentを省略できないので、JavaScriptから呼ばれたときの検査を確かめる
    const message = await errorMessageOf(() => {
      Reflect.apply(createApp, undefined, [pages, options]);
    });
    expect(message).toContain("createApp()");
    expect(message).toContain("document");
  });
});

describe("エラー画面のDocument", () => {
  test.each([
    ["404", "/nope", {}, 404],
    ["error()で返した404", "/missing", {}, 404],
    ["405", "/get-only", { method: "POST" }, 405],
    ["500", "/throws", {}, 500],
  ])("通常の%s画面もDocumentで包む", async (_, path, init, status) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request(`${path}?lang=en`, init);
    expect(response.status).toBe(status);
    const document = parseHtml(await response.text());
    expect(document.documentElement.getAttribute("lang")).toBe("en");
    expect(document.querySelector("head > title")?.textContent).toMatch(new RegExp(`^${status} `));
    expect(document.querySelector("body > h1")?.textContent).toMatch(new RegExp(`^${status} `));
  });

  test.each([
    ["/nope", {}, 404],
    ["/get-only", { method: "POST" }, 405],
    ["/throws", {}, 500],
  ])("利用者が指定したエラー画面(%s)もDocumentで包む", async (path, init, status) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await requestWithErrorPage(`${path}?lang=en`, init);
    expect(response.status).toBe(status);
    const document = parseHtml(await response.text());
    expect(document.documentElement.getAttribute("lang")).toBe("en");
    expect(document.querySelector("body > h1")?.textContent).toBe(`error ${status}`);
    expect(embeddedPageData(document).documentProps).toEqual({ lang: "en" });
  });

  test("documentPropsで例外が起きたら、Documentを使わない500画面を返し、ログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const app = createApp(pages, {
      root: "/pages",
      document: LangDocument,
      documentProps: () => {
        throw new Error("documentProps failed");
      },
    });
    const response = await requester(app)("/");
    expect(response.status).toBe(500);
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("500 Internal Server Error");
    expect(
      consoleError.mock.calls.some(([logged]) => logged instanceof Error && logged.message === "documentProps failed"),
    ).toBe(true);
  });

  test.each([
    ["404", "/nope", {}],
    ["error()で返した404", "/missing", {}],
    ["405", "/get-only", { method: "POST" }],
  ])("%sでもdocumentPropsで例外が起きたら、500画面を返す", async (_, path, init) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const app = createApp(pages, {
      root: "/pages",
      document: LangDocument,
      documentProps: () => {
        throw new Error("documentProps failed");
      },
    });
    const response = await requester(app)(path, init);
    expect(response.status).toBe(500);
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("500 Internal Server Error");
  });

  test("documentPropsで例外が起きても、1リクエストで1回だけ呼び、エラー画面のハンドラは動かさない", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const documentProps = vi.fn(() => {
      throw new Error("documentProps failed");
    });
    const errorHandler = vi.fn(({ status }: ErrorHandlerContext) => render(ErrorPage, { status }));
    const app = createApp(
      { ...pages, "/errors/error.tsx": page({ GET: errorHandler, components: { ErrorPage } }) },
      { root: "/pages", error: "/errors/error.tsx", document: LangDocument, documentProps },
    );
    const response = await requester(app)("/");
    expect(response.status).toBe(500);
    expect(documentProps).toHaveBeenCalledTimes(1);
    expect(errorHandler).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledTimes(1);
  });
});
