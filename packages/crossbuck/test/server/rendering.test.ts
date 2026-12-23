import { createElement, memo, type ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { render } from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";
import { expectEmbeddedPageData, moduleScriptSources, parseHtml } from "../helpers/html.js";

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
    expectEmbeddedPageData(await documentOf("/")).toEqual({
      page: "/pages/index.tsx",
      component: "HomePage",
      layout: "MainLayout",
      props: { message: "<hello>" },
      documentProps: {},
    });
  });

  test("includeに並べたものは、ページデータでincludeの位置で示す", async () => {
    expectEmbeddedPageData(await documentOf("/included")).toEqual({
      page: "/pages/included.tsx",
      component: "include[1]",
      layout: "include[0]",
      props: { message: "included" },
      documentProps: {},
    });
  });

  test("propsに</script>が含まれていても、ページデータは壊れず、要素も増えない", async () => {
    const document = await documentOf("/injection");
    expectEmbeddedPageData(document).toMatchObject({ props: { message: scriptInjection } });
    expect(document.getElementById("injected")).toBeNull();
  });

  test("statusとheadersを使う", async () => {
    const response = await request("/created");
    expect(response.status).toBe(201);
    expect(response.headers.get("X-Custom")).toBe("yes");
  });

  test.each([
    ["特定できないコンポーネント", "/unregistered"],
    ["特定できないレイアウト", "/unregistered-layout"],
    ["関数でないコンポーネント", "/memo"],
    ["関数でないレイアウト", "/memo-layout"],
  ])("%sは500にし、ログに出す", async (_, path) => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await request(path)).status).toBe(500);
    expect(consoleError).toHaveBeenCalled();
  });
});
