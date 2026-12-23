import { describe, expect, test } from "vitest";
import { createPageKeyResolver, createPageMatcher, readPagePatterns } from "../../src/page-patterns.js";
import { errorMessageOf } from "../helpers/errors.js";

const root = "/project";
const pagesFile = "/project/src/pages.ts";

const matcherFor = (code: string) => createPageMatcher(readPagePatterns(code, pagesFile), root, pagesFile);

describe("pagesのファイルからのパターンの取り出し", () => {
  test("文字列と配列のパターンを、すべてのimport.meta.globから集める", () => {
    const code = `
export const pages = import.meta.glob(["/pages/**/*.tsx", "/errors/*.tsx"])
export const more = import.meta.glob<{ GET: unknown }>("./extra/*.tsx", { query: "?raw", import: "GET" })
`;
    expect(readPagePatterns(code, pagesFile)).toEqual(["/pages/**/*.tsx", "/errors/*.tsx", "./extra/*.tsx"]);
  });

  test("pages.tsxに書いたJSXと一緒に読める", () => {
    const code = `
export const pages = import.meta.glob("/pages/**/*.tsx")
export const Document = ({ children }: { children: unknown }) => <html><body>{children}</body></html>
`;
    expect(readPagePatterns(code, "/project/pages.tsx")).toEqual(["/pages/**/*.tsx"]);
  });

  test.each([
    ["変数を渡す", "const pattern = '/pages/*.tsx'\nexport const pages = import.meta.glob(pattern)", "string literals"],
    [
      "照合に影響するオプションを使う",
      'export const pages = import.meta.glob("/pages/*.tsx", { base: "/pages" })',
      "base",
    ],
    ["import.meta.globを呼ばない", "export const pages = {}", "import.meta.glob"],
  ])("%sとエラーにする", async (_, code, expected) => {
    const message = await errorMessageOf(() => readPagePatterns(code, pagesFile));
    expect(message).toContain(pagesFile);
    expect(message).toContain(expected);
  });
});

describe("globの行き先の判定", () => {
  const isPage = matcherFor(
    `export const pages = import.meta.glob(["/pages/**/*.tsx", "/errors/*.tsx", "!/pages/**/_*.tsx"])`,
  );

  test.each([
    ["/project/pages/index.tsx", true],
    ["/project/pages/users/[id].tsx", true],
    ["/project/errors/error.tsx", true],
    ["/project/pages/users/[id].tsx?v=123", true],
    ["/project/pages/_draft.tsx", false],
    ["/project/layouts/main.tsx", false],
    ["/project/lib/api-client.ts", false],
    ["/project/errors/nested/error.tsx", false],
    ["/project/pages/node_modules/x.tsx", false],
    ["/other/pages/index.tsx", false],
  ])("%s は %s", (moduleId, expected) => {
    expect(isPage(moduleId)).toBe(expected);
  });

  test("./ と ../ で始まるパターンは、pagesのファイルがあるディレクトリから数える", () => {
    const isRelativePage = matcherFor(`export const pages = import.meta.glob(["./routes/*.tsx", "../errors/*.tsx"])`);
    expect(isRelativePage("/project/src/routes/index.tsx")).toBe(true);
    expect(isRelativePage("/project/errors/error.tsx")).toBe(true);
    expect(isRelativePage("/project/routes/index.tsx")).toBe(false);
  });

  test("/、./、../のどれでも始まらないパターンはエラーにする", async () => {
    const message = await errorMessageOf(() => matcherFor(`export const pages = import.meta.glob("pages/*.tsx")`));
    expect(message).toContain("pages/*.tsx");
  });
});

describe("globのキーの組み立て", () => {
  const keyResolverFor = (code: string) => createPageKeyResolver(readPagePatterns(code, pagesFile), root, pagesFile);

  test("/ で始まるパターンがあれば、rootからのパスに / を付ける", () => {
    const toPageKey = keyResolverFor(`export const pages = import.meta.glob(["/pages/**/*.tsx", "./errors/*.tsx"])`);
    expect(toPageKey("/project/pages/users/[id].tsx")).toBe("/pages/users/[id].tsx");
    expect(toPageKey("/project/src/errors/error.tsx")).toBe("/src/errors/error.tsx");
  });

  test("パターンがすべて ./ か ../ で始まれば、pagesのファイルがあるディレクトリからのパスにする", () => {
    const toPageKey = keyResolverFor(`export const pages = import.meta.glob(["./routes/*.tsx", "../errors/*.tsx"])`);
    expect(toPageKey("/project/src/routes/index.tsx")).toBe("./routes/index.tsx");
    expect(toPageKey("/project/errors/error.tsx")).toBe("../errors/error.tsx");
  });
});
