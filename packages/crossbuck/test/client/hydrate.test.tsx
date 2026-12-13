import { useState, type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import { hydrate } from "crossbuck/client";
import { render, type HandlerContext } from "crossbuck";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";
import { TestDocument } from "../helpers/document.js";
import { errorMessageOf } from "../helpers/errors.js";

const MainLayout = ({ children }: { children: ReactNode }) => <main>{children}</main>;

const PlainLayout = ({ children }: { children: ReactNode }) => <div data-layout="plain">{children}</div>;

const CounterPage = ({ label }: { label: string }) => {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {label}: {count}
    </button>
  );
};

const APage = ({ label }: { label: string }) => (
  <section data-page="a">
    <CounterPage label={label} />
  </section>
);

const BPage = ({ label }: { label: string }) => (
  <section data-page="b">
    <CounterPage label={label} />
  </section>
);

const hasQuery = (request: Request, name: string) => new URL(request.url).searchParams.has(name);

const pages = {
  "/pages/index.tsx": page({
    GET: () => render(CounterPage, { label: "<count>" }, { layout: MainLayout }),
    components: { CounterPage, MainLayout },
  }),
  "/pages/chosen-layout.tsx": page({
    GET: ({ request }: HandlerContext) =>
      render(CounterPage, { label: "chosen" }, { layout: hasQuery(request, "plain") ? PlainLayout : MainLayout }),
    components: { CounterPage },
    include: [MainLayout, PlainLayout],
  }),
  "/pages/chosen-page.tsx": page({
    GET: ({ request }: HandlerContext) => render(hasQuery(request, "b") ? BPage : APage, { label: "chosen" }),
    include: [APage, BPage],
  }),
};

const { open, loadServerHtml } = createClientTest(pages);

const button = () => document.querySelector("button");

describe("hydrate", () => {
  test("サーバーで描画したDOMをそのまま使い、警告を出さずに操作できるようにする", async () => {
    const consoleError = vi.spyOn(console, "error");
    await loadServerHtml("/");
    const serverButton = button();
    await hydrate(pages, { root: "/pages", document: TestDocument });
    serverButton?.click();
    await vi.waitFor(() => expect(button()?.textContent).toBe("<count>: 1"));
    expect(button()).toBe(serverButton);
    expect(consoleError).not.toHaveBeenCalled();
  });

  test.each([
    ["/chosen-layout", "main > button", "div[data-layout=plain]"],
    ["/chosen-layout?plain", "div[data-layout=plain] > button", "main"],
    ["/chosen-page", "section[data-page=a] > button", "section[data-page=b]"],
    ["/chosen-page?b", "section[data-page=b] > button", "section[data-page=a]"],
  ])("%s で実行時に選んだものだけを描画し、ハイドレートする", async (path, chosen, other) => {
    const consoleError = vi.spyOn(console, "error");
    await open(path);
    expect(document.querySelectorAll(chosen)).toHaveLength(1);
    expect(document.querySelector(other)).toBeNull();
    button()?.click();
    await vi.waitFor(() => expect(button()?.textContent).toBe("chosen: 1"));
    expect(consoleError).not.toHaveBeenCalled();
  });

  test.each([
    ["形が違うJSON", '{"page":1}'],
    ["JSONとして読めない", "{not json"],
    ["空", ""],
  ])("ページデータが%sならエラーにする", async (_, content) => {
    await loadServerHtml("/");
    const pageData = document.getElementById("__crossbuck");
    if (!pageData) {
      throw new Error("#__crossbuck is not rendered");
    }
    pageData.textContent = content;
    expect(await errorMessageOf(() => hydrate(pages, { root: "/pages", document: TestDocument }))).toContain(
      "#__crossbuck",
    );
  });

  test("ページデータの要素がなければエラーにする", async () => {
    await loadServerHtml("/");
    document.getElementById("__crossbuck")?.remove();
    expect(await errorMessageOf(() => hydrate(pages, { root: "/pages", document: TestDocument }))).toContain(
      "#__crossbuck",
    );
  });

  test("hydrate()に渡したページにないならエラーにする", async () => {
    const message = await errorMessageOf(() => open("/", {}));
    expect(message).toContain("/pages/index.tsx");
    expect(message).toContain("hydrate()");
  });

  test("ページにページのコンポーネントが見つからなければエラーにする", async () => {
    const pagesWithoutPage = { "/pages/index.tsx": page({ components: { MainLayout } }) };
    const message = await errorMessageOf(() => open("/", pagesWithoutPage));
    expect(message).toContain("CounterPage");
    expect(message).toContain("/pages/index.tsx");
  });

  test("ページにレイアウトが見つからなければエラーにする", async () => {
    const pagesWithoutLayout = { "/pages/index.tsx": page({ components: { CounterPage } }) };
    const message = await errorMessageOf(() => open("/", pagesWithoutLayout));
    expect(message).toContain("MainLayout");
    expect(message).toContain("/pages/index.tsx");
  });
});
