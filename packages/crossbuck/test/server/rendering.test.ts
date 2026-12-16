import { createElement, memo, type ReactNode } from "react";
import { afterEach, describe, expect, test, vi, type MockInstance } from "vitest";
import { render, type HandlerContext } from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";
import { embeddedPageData, moduleScriptSources, parseHtml } from "../helpers/html.js";

const MainLayout = ({ children }: { children: ReactNode }) => createElement("main", null, children);
const HomePage = ({ message }: { message: string }) => createElement("h1", null, message);
const MemoHomePage = memo(HomePage);
const MemoMainLayout = memo(MainLayout);

const scriptInjection = '</script><script id="injected">alert(1)</script><!--';

const request = createTestApp({
  "/pages/index.tsx": page({
    GET: () => render(HomePage, { message: "<hello>" }, { layout: MainLayout }),
    components: { HomePage, MainLayout },
  }),
  "/pages/created.tsx": page({
    GET: () => render(HomePage, { message: "created" }, { status: 201, headers: { "X-Custom": "yes" } }),
    components: { HomePage },
  }),
  "/pages/status/[code].tsx": page({
    GET: ({ params }: HandlerContext) => render(HomePage, { message: "error" }, { status: Number(params.code) }),
    components: { HomePage },
  }),
  "/pages/injection.tsx": page({
    GET: () => render(HomePage, { message: scriptInjection }),
    components: { HomePage },
  }),
  "/pages/unregistered.tsx": page({
    GET: () => render(HomePage, { message: "" }),
  }),
  "/pages/included.tsx": page({
    GET: () => render(HomePage, { message: "included" }, { layout: MainLayout }),
    include: [MainLayout, HomePage],
  }),
  "/pages/unregistered-layout.tsx": page({
    GET: () => render(HomePage, { message: "" }, { layout: MainLayout }),
    components: { HomePage },
  }),
  "/pages/memo.tsx": page({
    GET: () => render(MemoHomePage, { message: "" }),
    components: { MemoHomePage },
  }),
  "/pages/memo-layout.tsx": page({
    GET: () => render(HomePage, { message: "" }, { layout: MemoMainLayout }),
    components: { HomePage, MemoMainLayout },
  }),
});

afterEach(() => {
  vi.restoreAllMocks();
});

const documentOf = async (path: string) => parseHtml(await (await request(path)).text());

const errorMessageIn = <E>(error: E) => (error instanceof Error ? error.message : "");

const loggedErrorMessage = (consoleError: MockInstance<typeof console.error>) =>
  errorMessageIn(consoleError.mock.calls[0]?.[0]);

describe("render()の描画", () => {
  test("レイアウトで包んだHTMLを返す", async () => {
    const response = await request("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Vary")).toBe("X-Crossbuck-Navigation");
    expect(parseHtml(await response.text()).querySelector("body > main > h1")?.textContent).toBe("<hello>");
  });

  test("ブラウザの入口のscriptを入れる", async () => {
    expect(moduleScriptSources(await documentOf("/"))).toEqual(["/client.ts"]);
  });

  test("ページデータを埋め込む", async () => {
    expect(embeddedPageData(await documentOf("/"))).toEqual({
      page: "/pages/index.tsx",
      component: "HomePage",
      layout: "MainLayout",
      props: { message: "<hello>" },
      documentProps: {},
    });
  });

  test("includeに並べたものは、ページデータでincludeの位置で示す", async () => {
    expect(embeddedPageData(await documentOf("/included"))).toEqual({
      page: "/pages/included.tsx",
      component: "include[1]",
      layout: "include[0]",
      props: { message: "included" },
      documentProps: {},
    });
  });

  test("propsに</script>が含まれていても、ページデータは壊れず、要素も増えない", async () => {
    const document = await documentOf("/injection");
    expect(embeddedPageData(document).props).toEqual({ message: scriptInjection });
    expect(document.getElementById("injected")).toBeNull();
    expect(document.querySelectorAll("script")).toHaveLength(2);
  });

  test("statusとheadersを使う", async () => {
    const response = await request("/created");
    expect(response.status).toBe(201);
    expect(response.headers.get("X-Custom")).toBe("yes");
  });

  test.each([404, 422, 500, 503])("render()のstatusに %d を指定すれば、そのステータスでHTMLを返す", async (status) => {
    const response = await request(`/status/${status}`);
    expect(response.status).toBe(status);
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("error");
  });

  test("ブラウザで特定できないコンポーネントは500にし、ページの場所をログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await request("/unregistered")).status).toBe(500);
    expect(loggedErrorMessage(consoleError)).toContain("/pages/unregistered.tsx");
  });

  test("ブラウザで特定できないレイアウトは500にし、レイアウトだとログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await request("/unregistered-layout")).status).toBe(500);
    const message = loggedErrorMessage(consoleError);
    expect(message).toContain("/pages/unregistered-layout.tsx");
    expect(message).toMatch(/layout/i);
  });

  test("関数でないコンポーネントは500にし、関数でないことをログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await request("/memo")).status).toBe(500);
    const message = loggedErrorMessage(consoleError);
    expect(message).toContain("/pages/memo.tsx");
    expect(message).toContain("not a function");
  });

  test("関数でないレイアウトは500にし、関数でないことをログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await request("/memo-layout")).status).toBe(500);
    const message = loggedErrorMessage(consoleError);
    expect(message).toContain("/pages/memo-layout.tsx");
    expect(message).toMatch(/layout.*not a function/);
  });
});

describe("includeの案内", () => {
  test("特定できないコンポーネントのエラーは、includeに並べるよう案内する", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await request("/unregistered");
    expect(loggedErrorMessage(consoleError)).toContain("export const include");
  });

  test("特定できないレイアウトのエラーは、includeに並べるよう案内する", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await request("/unregistered-layout");
    expect(loggedErrorMessage(consoleError)).toContain("export const include");
  });
});
