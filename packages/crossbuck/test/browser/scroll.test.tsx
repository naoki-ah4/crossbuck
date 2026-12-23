import { describe, expect, test, vi } from "vitest";
import { navigate } from "crossbuck/client";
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
    <a href="#install">install</a>
    <div style={{ height: "3000px" }} />
    <h2 id="install">install</h2>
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

  test("ページ内のハッシュリンクを押すとその要素を、戻ると元の位置を表示する", async () => {
    await open("/guide");
    window.scrollTo(0, 700);
    document.querySelector<HTMLAnchorElement>('a[href="#install"]')?.click();
    await vi.waitFor(() => expect(location.hash).toBe("#install"));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(window.scrollY).toBeGreaterThan(2900);
    history.back();
    await vi.waitFor(() => expect(window.scrollY).toBe(700));
    expect(navigationRequests()).toEqual([]);
  });
});
