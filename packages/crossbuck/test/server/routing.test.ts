import { describe, expect, test } from "vitest";
import type { HandlerContext, PageLoaders } from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";

const echoRoute = (name: string) => page({ GET: ({ params }: HandlerContext) => Response.json({ name, params }) });

const echoPages = (keys: readonly string[]): PageLoaders<object> =>
  Object.fromEntries(keys.map((key) => [key, echoRoute(key.replace(/^\/pages\//, "").replace(/\.[jt]sx?$/, ""))]));

const request = createTestApp(
  echoPages([
    "/pages/index.tsx",
    "/pages/about.tsx",
    "/pages/[slug].tsx",
    "/pages/users/index.tsx",
    "/pages/users/new.tsx",
    "/pages/users/[id].tsx",
    "/pages/users/[id]/posts/[postId].tsx",
    "/pages/docs/guide.jsx",
    "/pages/日本語.tsx",
  ]),
);

const expectRouteOf = async (response: Response | Promise<Response>) => expect(await (await response).json());

const expectRoute = (path: string) => expectRouteOf(request(path));

describe("ルーティング", () => {
  test.each([
    ["/", "index", {}],
    ["/about", "about", {}],
    ["/users", "users/index", {}],
    ["/users/42", "users/[id]", { id: "42" }],
    ["/users/42/posts/7", "users/[id]/posts/[postId]", { id: "42", postId: "7" }],
    ["/docs/guide", "docs/guide", {}],
  ])("%s は %s が受ける", async (path, name, params) => {
    (await expectRoute(path)).toEqual({ name, params });
  });

  test.each(["/nope/deeper", "/users/42/posts", "/users/42/posts/7/comments"])(
    "%s はどのページにも一致せず404",
    async (path) => {
      expect((await request(path)).status).toBe(404);
    },
  );
});

describe("静的なルートと動的なルート", () => {
  test.each([
    ["定義順が静的なルートから", ["/pages/users/new.tsx", "/pages/users/[id].tsx"]],
    ["定義順が動的なルートから", ["/pages/users/[id].tsx", "/pages/users/new.tsx"]],
  ])("同じ位置なら静的なルートを優先する（%s）", async (_, keys) => {
    const requestUsers = createTestApp(echoPages(keys));
    expect(await (await requestUsers("/users/new")).json()).toEqual({ name: "users/new", params: {} });
    expect(await (await requestUsers("/users/42")).json()).toEqual({ name: "users/[id]", params: { id: "42" } });
  });

  test("トップレベルの動的なルートは、ほかに一致しないパスを受ける", async () => {
    (await expectRoute("/anything")).toEqual({ name: "[slug]", params: { slug: "anything" } });
  });

  test("/users/index はindex.tsxではなく [id] が受ける", async () => {
    (await expectRoute("/users/index")).toEqual({ name: "users/[id]", params: { id: "index" } });
  });

  test.each([
    ["定義順が静的なルートから", ["/pages/a/[b].tsx", "/pages/[a]/b.tsx"]],
    ["定義順が動的なルートから", ["/pages/[a]/b.tsx", "/pages/a/[b].tsx"]],
  ])("動的なセグメントの数が同じなら、手前のセグメントが静的なルートを優先する（%s）", async (_, keys) => {
    const requestAmbiguous = createTestApp(echoPages(keys));
    expect(await (await requestAmbiguous("/a/b")).json()).toEqual({ name: "a/[b]", params: { b: "b" } });
  });
});

describe("URLの細かい形", () => {
  test.each([["末尾のスラッシュ", "/users/42/", "users/[id]", { id: "42" }]])(
    "%s は無視する: %s",
    async (_, path, name, params) => {
      (await expectRoute(path)).toEqual({ name, params });
    },
  );

  test("大文字と小文字を区別する", async () => {
    (await expectRoute("/About")).toMatchObject({ name: "[slug]" });
    expect((await request("/USERS/42")).status).toBe(404);
  });

  test("連続したスラッシュは詰めずに、空のセグメントとして照合する", async () => {
    expect((await request("/users//42")).status).toBe(404);
  });
});

describe("空のセグメント", () => {
  const requestEmpty = createTestApp(
    echoPages(["/pages/users/[id]/posts.tsx", "/pages/docs/[...slug].tsx", "/pages/[...rest].tsx"]),
  );
  const expectEmptyRoute = (path: string) => expectRouteOf(requestEmpty(path));

  test("[id]は空のセグメントに一致しない", async () => {
    (await expectEmptyRoute("/users//posts")).toMatchObject({ name: "[...rest]" });
    (await expectEmptyRoute("/users/1/posts")).toEqual({ name: "users/[id]/posts", params: { id: "1" } });
  });

  test.each([
    ["/docs/a//b", "a//b"],
    ["/docs//b", "/b"],
    ["/docs/a//", "a/"],
  ])("[...slug]は空のセグメントも含めて一致する: %s", async (path, slug) => {
    (await expectEmptyRoute(path)).toEqual({ name: "docs/[...slug]", params: { slug } });
  });
});

describe("paramsのデコード", () => {
  test.each([
    ["日本語", "/users/%E5%A4%AA%E9%83%8E", "太郎"],
    ["エンコードしたスラッシュは1つのセグメントのまま", "/users/a%2Fb", "a/b"],
    ["空白", "/users/john%20doe", "john doe"],
    ["+は空白にしない", "/users/a+b", "a+b"],
    ["ドット", "/users/john.doe", "john.doe"],
    ["エンコードした%", "/users/100%25", "100%"],
    ["壊れたエンコードはデコードしない", "/users/%E0", "%E0"],
  ])("%s: %s", async (_, path, id) => {
    (await expectRoute(path)).toEqual({ name: "users/[id]", params: { id } });
  });

  test("静的なセグメントもデコードしてから比べる", async () => {
    (await expectRoute("/%E6%97%A5%E6%9C%AC%E8%AA%9E")).toMatchObject({ name: "日本語" });
    (await expectRoute("/%61bout")).toMatchObject({ name: "about" });
  });
});

describe("同じURLを受けるページ", () => {
  test.each([
    ["ファイルとindex", ["/pages/about.tsx", "/pages/about/index.tsx"]],
    ["パラメーター名だけ違う動的なルート", ["/pages/users/[id].tsx", "/pages/users/[userId].tsx"]],
    ["拡張子だけ違う", ["/pages/about.tsx", "/pages/about.jsx"]],
  ])("%sはcreateAppでエラーにする", (_, keys) => {
    expect(() => createTestApp(echoPages(keys))).toThrow();
  });
});

describe("[...slug]", () => {
  const requestDocs = createTestApp(
    echoPages([
      "/pages/docs/[...slug].tsx",
      "/pages/docs/[id].tsx",
      "/pages/docs/guide.tsx",
      "/pages/docs/guide/[...rest].tsx",
    ]),
  );
  const expectDocsRoute = (path: string) => expectRouteOf(requestDocs(path));

  test.each([
    ["/docs/a/b", "docs/[...slug]", { slug: "a/b" }],
    ["/docs/a/b/c", "docs/[...slug]", { slug: "a/b/c" }],
    ["/docs/guide/x/y", "docs/guide/[...rest]", { rest: "x/y" }],
  ])("%s は %s が受け、残りのセグメントを/でつなぐ", async (path, name, params) => {
    (await expectDocsRoute(path)).toEqual({ name, params });
  });

  test("同じ位置なら、静的なルート、[id]、[...slug]の順に優先する", async () => {
    (await expectDocsRoute("/docs/guide")).toMatchObject({ name: "docs/guide" });
    (await expectDocsRoute("/docs/intro")).toMatchObject({ name: "docs/[id]" });
    (await expectDocsRoute("/docs/intro/more")).toMatchObject({ name: "docs/[...slug]" });
  });

  test("0個のセグメントには一致しない", async () => {
    expect((await requestDocs("/docs")).status).toBe(404);
  });

  test.each([
    ["/docs/a/b/c/", "a/b/c"],
    ["/docs/a/b/", "a/b"],
  ])("末尾のスラッシュは値に含めない: %s", async (path, slug) => {
    (await expectDocsRoute(path)).toEqual({ name: "docs/[...slug]", params: { slug } });
  });

  test("セグメントごとにデコードしてから/でつなぐ", async () => {
    (await expectDocsRoute("/docs/a%2Fb/%E5%A4%AA%E9%83%8E")).toMatchObject({ params: { slug: "a/b/太郎" } });
  });

  test("最後のセグメント以外の[...slug]はcreateAppでエラーにする", () => {
    expect(() => createTestApp(echoPages(["/pages/[...slug]/edit.tsx"]))).toThrow();
  });

  test("パラメーター名だけ違う[...slug]は、同じURLを受けるページとしてエラーにする", () => {
    expect(() => createTestApp(echoPages(["/pages/docs/[...slug].tsx", "/pages/docs/[...path].tsx"]))).toThrow();
  });
});

describe("Honoが特別に扱う記号", () => {
  test.each(["/pages/files/*.tsx", "/pages/:id.tsx"])("%s はcreateAppでエラーにする", (key) => {
    expect(() => createTestApp(echoPages([key]))).toThrow();
  });
});

describe("root", () => {
  test("rootの外のモジュールはURLにならない", async () => {
    const requestWithOutside = createTestApp(echoPages(["/pages/index.tsx", "/errors/error.tsx", "/lib/tool.tsx"]));
    expect((await requestWithOutside("/errors/error")).status).toBe(404);
    expect((await requestWithOutside("/lib/tool")).status).toBe(404);
    (await expectRouteOf(requestWithOutside("/"))).toMatchObject({ name: "index" });
  });

  test.each(["/app/routes", "/app/routes/"])("rootからの相対パスがURLになる（root: %s）", async (root) => {
    const requestRoutes = createTestApp(
      { "/app/routes/users/[id].tsx": echoRoute("users/[id]"), "/pages/about.tsx": echoRoute("about") },
      { root },
    );
    expect(await (await requestRoutes("/users/1")).json()).toEqual({ name: "users/[id]", params: { id: "1" } });
    expect((await requestRoutes("/about")).status).toBe(404);
  });

  test("名前がrootで始まるだけの別のディレクトリはURLにならない", async () => {
    const requestWithSibling = createTestApp(echoPages(["/pages/index.tsx", "/pages-old/about.tsx"]));
    expect((await requestWithSibling("/about")).status).toBe(404);
  });

  test("rootが/なら、すべてのモジュールがURLになる", async () => {
    const requestAll = createTestApp({ "/about.tsx": echoRoute("about") }, { root: "/" });
    expect(await (await requestAll("/about")).json()).toEqual({ name: "about", params: {} });
  });
});
