import { describe, expect, test, vi } from "vitest";
import { Link, navigate } from "crossbuck/client";
import { render, type HandlerContext } from "crossbuck";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";

const TallPage = ({ id }: { id: string }) => (
  <article>
    <h1>tall {id}</h1>
    <div style={{ height: "5000px" }} />
  </article>
);

const GuidePage = () => (
  <article>
    <h1>guide</h1>
    <a href="#install">install</a>
    <Link href="#usage">usage</Link>
    <div style={{ height: "3000px" }} />
    <h2 id="install">install</h2>
    <div style={{ height: "3000px" }} />
    <h2 id="usage">usage</h2>
    <div style={{ height: "3000px" }} />
  </article>
);

const { open, navigationRequests } = createClientTest({
  "/pages/guide.tsx": page({
    GET: () => render(GuidePage, {}),
    components: { GuidePage },
  }),
  "/pages/tall/[id].tsx": page({
    GET: ({ params }: HandlerContext) => render(TallPage, { id: params.id ?? "" }),
    components: { TallPage },
  }),
});

const heading = () => document.querySelector("h1")?.textContent;

describe("スクロール", () => {
  test("遷移したら一番上を表示する", async () => {
    await open("/tall/1");
    window.scrollTo(0, 1200);
    await navigate("/tall/2");
    expect(heading()).toBe("tall 2");
    expect(window.scrollY).toBe(0);
  });

  test("戻ったら、離れたときの位置を表示する", async () => {
    await open("/tall/1");
    window.scrollTo(0, 1200);
    await navigate("/tall/2");
    window.scrollTo(0, 300);
    history.back();
    await vi.waitFor(() => expect(heading()).toBe("tall 1"));
    await vi.waitFor(() => expect(window.scrollY).toBe(1200));
  });
});

const clickHashLink = async (hash: string) => {
  const popState = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
  document.querySelector<HTMLAnchorElement>(`a[href="${hash}"]`)?.click();
  await popState;
};

const distanceFromTop = (id: string): number =>
  Math.abs(Math.round(document.getElementById(id)?.getBoundingClientRect().top ?? Number.NaN));

describe("ページ内のハッシュリンク", () => {
  test.each([
    ["<a>", "install"],
    ["<Link>", "usage"],
  ])("%sを押すと、ハンドラを実行し直さずに、その要素を表示する", async (_, id) => {
    await open("/guide");
    await clickHashLink(`#${id}`);
    await vi.waitFor(() => expect(distanceFromTop(id)).toBe(0));
    expect(location.hash).toBe(`#${id}`);
    expect(navigationRequests()).toEqual([]);
  });

  test("同じリンクをもう一度押しても、その要素を表示する", async () => {
    await open("/guide");
    await clickHashLink("#install");
    window.scrollTo(0, 500);
    await clickHashLink("#install");
    await vi.waitFor(() => expect(distanceFromTop("install")).toBe(0));
  });

  test("戻るとリンクを押した位置を、進むとハッシュの要素を表示する", async () => {
    await open("/guide");
    window.scrollTo(0, 700);
    await clickHashLink("#install");
    history.back();
    await vi.waitFor(() => expect(window.scrollY).toBe(700));
    expect(location.hash).toBe("");
    history.forward();
    await vi.waitFor(() => expect(distanceFromTop("install")).toBe(0));
    expect(navigationRequests()).toEqual([]);
  });

  test("別のページへ移ってから戻ると、離れたときの位置を表示する", async () => {
    await open("/guide");
    window.scrollTo(0, 700);
    await clickHashLink("#install");
    window.scrollTo(0, 4000);
    await navigate("/tall/1");
    history.back();
    await vi.waitFor(() => expect(heading()).toBe("guide"));
    await vi.waitFor(() => expect(window.scrollY).toBe(4000));
    history.back();
    await vi.waitFor(() => expect(window.scrollY).toBe(700));
  });

  test("別のページのハッシュへ移ると、その要素を表示し、戻ると元の位置を表示する", async () => {
    await open("/tall/1");
    window.scrollTo(0, 1200);
    await navigate("/guide#usage");
    expect(distanceFromTop("usage")).toBe(0);
    history.back();
    await vi.waitFor(() => expect(heading()).toBe("tall 1"));
    await vi.waitFor(() => expect(window.scrollY).toBe(1200));
  });
});
