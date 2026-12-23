import { lazy, Suspense, useState } from "react";
import { Link } from "crossbuck/client";
import { render, type DocumentProps } from "crossbuck";
import { describe, expect, test, vi } from "vitest";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";

const NavDocument = ({ children }: DocumentProps) => (
  <html>
    <body>
      <nav>
        <Link href="/broken">broken</Link>
        <Link href="/lazy-broken">lazy-broken</Link>
      </nav>
      {children}
    </body>
  </html>
);

const HomePage = () => <h1>home</h1>;

const ThrowOnClickPage = () => {
  const [clicked, setClicked] = useState(false);
  if (clicked) {
    throw new Error("clicked");
  }
  return (
    <button type="button" onClick={() => setClicked(true)}>
      throw
    </button>
  );
};

const BrokenPage = () => {
  throw new Error("boom");
};

const LazyBrokenInner = lazy(async () => ({ default: BrokenPage }));

const LazyBrokenPage = () => (
  <Suspense fallback={<p>loading</p>}>
    <LazyBrokenInner />
  </Suspense>
);

const { open } = createClientTest(
  {
    "/pages/index.tsx": page({ GET: () => render(HomePage, {}), components: { HomePage } }),
    "/pages/throw-on-click.tsx": page({ GET: () => render(ThrowOnClickPage, {}), components: { ThrowOnClickPage } }),
    "/pages/broken.tsx": page({ GET: () => render(BrokenPage, {}), components: { BrokenPage } }),
    "/pages/lazy-broken.tsx": page({ GET: () => render(LazyBrokenPage, {}), components: { LazyBrokenPage } }),
  },
  { document: NavDocument, documentProps: () => ({}) },
);

const clickLink = (href = "/broken") =>
  document.querySelector(`nav a[href="${href}"]`)?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

describe("遷移した先の描画で起きた例外", () => {
  test("<Link>で遷移した先の描画で例外が起きたら、遷移先のURLでページを読み直す", async () => {
    await open("/");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    clickLink();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(location.pathname).toBe("/broken");
    expect(document.querySelector('nav a[href="/broken"]')?.textContent).toBe("broken");
  });

  test("戻ったときに描画で例外が起きても、ページを読み直す", async () => {
    await open("/");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    history.replaceState(null, "", "/broken");
    history.pushState(null, "", "/");
    history.back();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });

  test("遷移の描画でないときの例外では、ページを読み直さない", async () => {
    await open("/throw-on-click");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    document.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector("button")).toBeNull());
    expect(reload).not.toHaveBeenCalled();
  });

  test("<Suspense>の中で遷移の描画のあとに起きた例外では、ページを読み直さない", async () => {
    await open("/");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    clickLink("/lazy-broken");
    await vi.waitFor(() => expect(document.querySelector("nav")).toBeNull());
    expect(reload).not.toHaveBeenCalled();
  });
});
