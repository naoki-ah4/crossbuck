import { useEffect, useId, useState, type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import { hydrate, navigate } from "crossbuck/client";
import { render, type DocumentPropsContext, type HandlerContext } from "crossbuck";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";
import { LangDocument } from "../helpers/document.js";
import { errorMessageOf } from "../helpers/errors.js";

const Counter = () => {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {count}
    </button>
  );
};

const MainLayout = ({ children }: { children: ReactNode }) => (
  <main>
    <Counter />
    {children}
  </main>
);

const ArticlePage = ({ title }: { title: string }) => (
  <>
    <title>{title}</title>
    <h1>{title}</h1>
  </>
);

const FormPage = () => {
  const id = useId();
  const [hydratedId, setHydratedId] = useState("");
  useEffect(() => setHydratedId(id), [id]);
  return (
    <>
      <label htmlFor={id}>name</label>
      <input id={id} />
      <output>{hydratedId}</output>
    </>
  );
};

const pages = {
  "/pages/[lang]/index.tsx": page({
    GET: ({ params }: HandlerContext) =>
      render(ArticlePage, { title: `article ${params.lang}` }, { layout: MainLayout }),
    components: { ArticlePage, MainLayout },
  }),
  "/pages/[lang]/form.tsx": page({
    GET: () => render(FormPage, {}, { layout: MainLayout }),
    components: { FormPage, MainLayout },
  }),
};

const langFromPath = ({ c }: DocumentPropsContext) => ({ lang: c.req.path.split("/")[1] ?? "" });

const { open } = createClientTest(pages, { document: LangDocument, documentProps: langFromPath });

const lang = () => document.documentElement.getAttribute("lang");

const counter = () => document.querySelector("button");

describe("Document", () => {
  test("サーバーが決めたDocumentのpropsで、警告を出さずにハイドレートする", async () => {
    const consoleError = vi.spyOn(console, "error");
    await open("/ja");
    expect(lang()).toBe("ja");
    expect(document.body.dataset.lang).toBe("ja");
    expect(document.title).toBe("article ja");
    expect(consoleError).not.toHaveBeenCalled();
  });

  test("ハイドレートしたページのuseIdは、サーバーが描画したidと同じになる", async () => {
    const consoleError = vi.spyOn(console, "error");
    await open("/ja/form");
    const serverId = document.querySelector("input")?.id;
    expect(serverId).toBeTruthy();
    await vi.waitFor(() => expect(document.querySelector("output")?.textContent).toBe(serverId));
    expect(consoleError).not.toHaveBeenCalled();
  });

  test("言語をまたいで遷移すると、<html lang>を遷移先の値にし、同じレイアウトの状態を保つ", async () => {
    await open("/ja");
    const layoutCounter = counter();
    layoutCounter?.click();
    await vi.waitFor(() => expect(counter()?.textContent).toBe("1"));
    await navigate("/en");
    expect(lang()).toBe("en");
    expect(document.body.dataset.lang).toBe("en");
    expect(document.querySelector("h1")?.textContent).toBe("article en");
    expect(document.title).toBe("article en");
    expect(counter()).toBe(layoutCounter);
    expect(counter()?.textContent).toBe("1");
  });

  test("戻ると進むでも、<html lang>を遷移先の値にする", async () => {
    await open("/ja");
    await navigate("/en");
    history.back();
    await vi.waitFor(() => expect(lang()).toBe("ja"));
    expect(document.querySelector("h1")?.textContent).toBe("article ja");
    history.forward();
    await vi.waitFor(() => expect(lang()).toBe("en"));
    expect(document.querySelector("h1")?.textContent).toBe("article en");
  });

  test("hydrate()にdocumentを渡さないとエラーにする", async () => {
    // 型ではdocumentを省略できないので、JavaScriptから呼ばれたときの検査を確かめる
    const message = await errorMessageOf(async () => {
      await Reflect.apply(hydrate, undefined, [pages, { root: "/pages" }]);
    });
    expect(message).toContain("hydrate()");
    expect(message).toContain("document");
  });
});
