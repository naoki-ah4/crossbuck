import { createElement } from "react";
import { describe, expect, test, vi } from "vitest";
import { render } from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";
import { modulePreloadHrefs, parseHtml } from "../helpers/html.js";

vi.mock("virtual:crossbuck/document", () => ({
  clientEntry: {
    modules: ["/client.js"],
    preloads: ["/react.js"],
    styles: [],
    pageStyles: {},
    pageModules: { "/pages/index.tsx": ["/layout.js", "/index.js"], "/pages/other.tsx": ["/other.js"] },
  },
}));

const HomePage = () => createElement("h1", null, "home");

const request = createTestApp({
  "/pages/index.tsx": page({ GET: () => render(HomePage, {}), components: { HomePage } }),
  "/pages/other.tsx": page({ GET: () => render(HomePage, {}), components: { HomePage } }),
  "/pages/unlisted.tsx": page({ GET: () => render(HomePage, {}), components: { HomePage } }),
});

const modulePreloadsOf = async (path: string) => modulePreloadHrefs(parseHtml(await (await request(path)).text()));

describe("ブラウザの入口が読み込むファイル", () => {
  test("HTMLは入口のモジュールに続けて、描画するページのモジュールだけをmodulepreloadで先読みさせる", async () => {
    expect(await modulePreloadsOf("/")).toEqual(["/client.js", "/react.js", "/layout.js", "/index.js"]);
    expect(await modulePreloadsOf("/other")).toEqual(["/client.js", "/react.js", "/other.js"]);
  });

  test("ページのモジュールが分からなければ、入口のモジュールだけを先読みさせる", async () => {
    expect(await modulePreloadsOf("/unlisted")).toEqual(["/client.js", "/react.js"]);
  });
});
