import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { navigate } from "crossbuck/client";
import { redirect, render, type HandlerContext } from "crossbuck";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";

const Counter = ({ name }: { name: string }) => {
  const [count, setCount] = useState(0);
  return (
    <button type="button" data-counter={name} onClick={() => setCount(count + 1)}>
      {count}
    </button>
  );
};

const MainLayout = ({ children }: { children: ReactNode }) => (
  <main>
    <Counter name="layout" />
    {children}
  </main>
);

const UserPage = ({ id }: { id: string }) => (
  <section>
    <h1>user {id}</h1>
    <Counter name="page" />
  </section>
);

const OtherPage = () => <h1>other</h1>;

const GuidePage = () => (
  <article>
    <h1>guide</h1>
    <h2 id="install">install</h2>
    <h2 id="使い方">使い方</h2>
  </article>
);

const slowResponses = { release: new Map<string, () => void>() };

const waitForRelease = (id: string) =>
  new Promise<void>((resolve) => {
    slowResponses.release.set(id, resolve);
  });

const { open, navigationRequests, requests } = createClientTest({
  "/pages/users/[id].tsx": page({
    GET: ({ params }: HandlerContext) =>
      params.id === "me" ? redirect("/users/1") : render(UserPage, { id: params.id ?? "" }, { layout: MainLayout }),
    components: { UserPage, MainLayout },
  }),
  "/pages/other.tsx": page({
    GET: () => render(OtherPage, {}),
    components: { OtherPage },
  }),
  "/pages/slow/[id].tsx": page({
    GET: async ({ params }: HandlerContext) => {
      await waitForRelease(params.id ?? "");
      return render(UserPage, { id: `slow ${params.id}` }, { layout: MainLayout });
    },
    components: { UserPage, MainLayout },
  }),
  "/pages/guide.tsx": page({
    GET: () => render(GuidePage, {}),
    components: { GuidePage },
  }),
  "/pages/old-guide.tsx": page({ GET: () => redirect("/guide") }),
  "/pages/api.tsx": page({ GET: () => Response.json({ ok: true }) }),
  "/pages/plain.tsx": page({
    GET: () =>
      new Response("<!doctype html><html><body><h1>plain</h1></body></html>", {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
  }),
});

afterEach(() => {
  slowResponses.release.clear();
});

const heading = () => document.querySelector("h1")?.textContent;
const counter = (name: string) => document.querySelector(`[data-counter="${name}"]`);
const clickCounter = (name: string) => {
  if (counter(name) instanceof HTMLElement) {
    counter(name)?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
};

const stubDocumentNavigation = () => ({
  assign: vi.spyOn(location, "assign").mockImplementation(() => undefined),
  reload: vi.spyOn(location, "reload").mockImplementation(() => undefined),
});

describe("ページへの遷移", () => {
  test("ページデータを受け取って描画し、URLを履歴に積む", async () => {
    await open("/users/1");
    const historyLength = history.length;
    await navigate("/users/2");
    expect(heading()).toBe("user 2");
    expect(location.pathname).toBe("/users/2");
    expect(history.length).toBe(historyLength + 1);
    expect(navigationRequests()).toEqual(["/users/2"]);
  });

  test("replaceを指定すると、履歴を積まずにURLと表示を置き換える", async () => {
    await open("/users/1");
    const historyLength = history.length;
    await navigate("/users/2", { replace: true });
    expect(heading()).toBe("user 2");
    expect(location.pathname).toBe("/users/2");
    expect(history.length).toBe(historyLength);
  });

  test("replaceで置き換えた前のページには、戻っても戻らない", async () => {
    await open("/users/1");
    await navigate("/users/2");
    await navigate("/users/3", { replace: true });
    history.back();
    await vi.waitFor(() => expect(heading()).toBe("user 1"));
    expect(location.pathname).toBe("/users/1");
  });

  test("同じレイアウトなら状態を保ち、ページの状態はURLが変われば作り直す", async () => {
    await open("/users/1");
    clickCounter("layout");
    clickCounter("page");
    await vi.waitFor(() => expect(counter("page")?.textContent).toBe("1"));
    await navigate("/users/2");
    expect(counter("layout")?.textContent).toBe("1");
    expect(counter("page")?.textContent).toBe("0");
  });

  test("レイアウトの違うページに移ればレイアウトもなくなる", async () => {
    await open("/users/1");
    await navigate("/other");
    expect(heading()).toBe("other");
    expect(counter("layout")).toBeNull();
  });

  test("リダイレクトをたどり、たどった先のURLにする", async () => {
    await open("/users/2");
    await navigate("/users/me");
    expect(heading()).toBe("user 1");
    expect(location.pathname).toBe("/users/1");
  });

  test("遷移が重なり、古い遷移の応答があとに届いても、最後に始めた遷移だけを描画する", async () => {
    await open("/users/1");
    const slowNavigation = navigate("/slow/a");
    await vi.waitFor(() => expect(slowResponses.release.has("a")).toBe(true));
    await navigate("/users/2");
    slowResponses.release.get("a")?.();
    await slowNavigation;
    expect(heading()).toBe("user 2");
    expect(location.pathname).toBe("/users/2");
  });

  test("遷移が重なり、古い遷移の応答が先に届いても、それを描画も履歴に積みもしない", async () => {
    await open("/users/1");
    const historyLength = history.length;
    const olderNavigation = navigate("/slow/a");
    await vi.waitFor(() => expect(slowResponses.release.has("a")).toBe(true));
    const newerNavigation = navigate("/slow/b");
    await vi.waitFor(() => expect(slowResponses.release.has("b")).toBe(true));
    slowResponses.release.get("a")?.();
    await olderNavigation;
    expect(heading()).toBe("user 1");
    expect(location.pathname).toBe("/users/1");
    slowResponses.release.get("b")?.();
    await newerNavigation;
    expect(heading()).toBe("user slow b");
    expect(location.pathname).toBe("/slow/b");
    expect(history.length).toBe(historyLength + 1);
  });
});

const blockHistoryWritesLikeCanceledNavigateEvent = () => {
  vi.spyOn(history, "pushState").mockImplementation(() => undefined);
  vi.spyOn(history, "replaceState").mockImplementation(() => undefined);
};

describe("navigateイベントで止められた遷移", () => {
  test("履歴に積めなければ、画面を差し替えない", async () => {
    await open("/users/1");
    clickCounter("page");
    await vi.waitFor(() => expect(counter("page")?.textContent).toBe("1"));
    blockHistoryWritesLikeCanceledNavigateEvent();
    await navigate("/users/2");
    expect(heading()).toBe("user 1");
    expect(counter("page")?.textContent).toBe("1");
    expect(location.pathname).toBe("/users/1");
  });

  test("replaceで置き換えられなければ、画面を差し替えない", async () => {
    await open("/users/1");
    blockHistoryWritesLikeCanceledNavigateEvent();
    await navigate("/other", { replace: true });
    expect(heading()).toBe("user 1");
    expect(location.pathname).toBe("/users/1");
  });

  test("同じURLへの遷移でも、止められたら画面を描画し直さずスクロールもしない", async () => {
    await open("/users/1");
    blockHistoryWritesLikeCanceledNavigateEvent();
    const scrollTo = vi.spyOn(window, "scrollTo");
    await navigate("/users/1");
    expect(scrollTo).not.toHaveBeenCalled();
    expect(heading()).toBe("user 1");
  });

  test("render()以外のHTMLでも、履歴に積めなければドキュメントを差し替えない", async () => {
    await open("/users/1");
    blockHistoryWritesLikeCanceledNavigateEvent();
    await navigate("/plain");
    expect(heading()).toBe("user 1");
    expect(location.pathname).toBe("/users/1");
  });
});

describe("ページ以外への遷移", () => {
  test("どのページにも一致しないURLはfetchせずにブラウザで開く", async () => {
    await open("/users/1");
    const documentNavigation = stubDocumentNavigation();
    await navigate("/nope");
    expect(requests()).toEqual([]);
    expect(documentNavigation.assign).toHaveBeenCalledWith("/nope");
  });

  test("render()以外でHTMLでもない応答なら、そのURLをブラウザで開き直す", async () => {
    await open("/users/1");
    const documentNavigation = stubDocumentNavigation();
    await navigate("/api");
    expect(documentNavigation.assign).toHaveBeenCalledWith("/api");
    expect(heading()).toBe("user 1");
  });

  test("render()以外のHTMLなら、開き直さずにその内容を表示する", async () => {
    await open("/users/1");
    const documentNavigation = stubDocumentNavigation();
    await navigate("/plain");
    expect(heading()).toBe("plain");
    expect(location.pathname).toBe("/plain");
    expect(documentNavigation.assign).not.toHaveBeenCalled();
    expect(navigationRequests()).toEqual(["/plain"]);
  });
});

describe("遷移の失敗", () => {
  const failFetch = () => vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));

  test("fetchが失敗したら、遷移先のURLをブラウザで開き直す", async () => {
    await open("/users/1");
    const documentNavigation = stubDocumentNavigation();
    failFetch();
    await navigate("/users/2");
    expect(documentNavigation.assign).toHaveBeenCalledWith("/users/2");
    expect(heading()).toBe("user 1");
    expect(location.pathname).toBe("/users/1");
  });

  test("ページのモジュールを読み込めなければ、遷移先のURLをブラウザで開き直す", async () => {
    const failingClientPages = {
      "/pages/users/[id].tsx": page({
        GET: () => render(UserPage, { id: "1" }, { layout: MainLayout }),
        components: { UserPage, MainLayout },
      }),
      "/pages/other.tsx": () => Promise.reject(new TypeError("Failed to fetch dynamically imported module")),
    };
    await open("/users/1", failingClientPages);
    const documentNavigation = stubDocumentNavigation();
    await navigate("/other");
    expect(documentNavigation.assign).toHaveBeenCalledWith("/other");
    expect(heading()).toBe("user 1");
    expect(location.pathname).toBe("/users/1");
  });

  test("戻るでfetchが失敗したら、戻った先のURLをブラウザで開き直す", async () => {
    await open("/users/1");
    await navigate("/users/2");
    const documentNavigation = stubDocumentNavigation();
    failFetch();
    history.back();
    await vi.waitFor(() => expect(documentNavigation.assign).toHaveBeenCalledWith(`${location.origin}/users/1`));
  });
});

describe("ハッシュ付きのURLへの遷移", () => {
  const spyScrollIntoView = () => vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);

  test("ハッシュをURLに残し、同じidの要素までスクロールする", async () => {
    await open("/users/1");
    const scrollIntoView = spyScrollIntoView();
    await navigate("/guide#install");
    expect(location.pathname).toBe("/guide");
    expect(location.hash).toBe("#install");
    expect(scrollIntoView.mock.contexts).toEqual([document.getElementById("install")]);
  });

  test("パーセントエンコードしたハッシュは、デコードしたidの要素を探す", async () => {
    await open("/users/1");
    const scrollIntoView = spyScrollIntoView();
    await navigate(`/guide#${encodeURIComponent("使い方")}`);
    expect(scrollIntoView.mock.contexts).toEqual([document.getElementById("使い方")]);
  });

  test("リダイレクトしても、リダイレクト先にハッシュがなければ元のハッシュを残す", async () => {
    await open("/users/1");
    const scrollIntoView = spyScrollIntoView();
    await navigate("/old-guide#install");
    expect(location.pathname).toBe("/guide");
    expect(location.hash).toBe("#install");
    expect(scrollIntoView.mock.contexts).toEqual([document.getElementById("install")]);
  });

  test("同じidの要素がなければ、ページの一番上を表示する", async () => {
    await open("/users/1");
    const scrollIntoView = spyScrollIntoView();
    const scrollTo = vi.spyOn(window, "scrollTo");
    await navigate("/guide#nope");
    expect(location.hash).toBe("#nope");
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe("戻ると進む", () => {
  test("戻るで前のページをもう一度受け取って描画する", async () => {
    await open("/users/1");
    await navigate("/users/2");
    history.back();
    await vi.waitFor(() => expect(heading()).toBe("user 1"));
    expect(location.pathname).toBe("/users/1");
    expect(navigationRequests()).toEqual(["/users/2", "/users/1"]);
  });

  test("戻ったあとに進むと、次のページをもう一度受け取って描画する", async () => {
    await open("/users/1");
    await navigate("/users/2");
    history.back();
    await vi.waitFor(() => expect(heading()).toBe("user 1"));
    history.forward();
    await vi.waitFor(() => expect(heading()).toBe("user 2"));
    expect(location.pathname).toBe("/users/2");
    expect(navigationRequests()).toEqual(["/users/2", "/users/1", "/users/2"]);
  });
});

describe("ハッシュだけの移動", () => {
  const moveToHash = (hash: string) => {
    history.pushState(null, "", hash);
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
  };

  test("同じidの要素がなければ、ハンドラを実行し直さず、スクロールもしない", async () => {
    await open("/guide");
    const scrollTo = vi.spyOn(window, "scrollTo");
    moveToHash("#nope");
    expect(scrollTo).not.toHaveBeenCalled();
    expect(requests()).toEqual([]);
  });

  test("遷移を待っている間に移動したら、その遷移をやめる", async () => {
    await open("/guide");
    const slowNavigation = navigate("/slow/a");
    await vi.waitFor(() => expect(slowResponses.release.has("a")).toBe(true));
    moveToHash("#install");
    slowResponses.release.get("a")?.();
    await slowNavigation;
    expect(heading()).toBe("guide");
    expect(location.hash).toBe("#install");
  });
});
