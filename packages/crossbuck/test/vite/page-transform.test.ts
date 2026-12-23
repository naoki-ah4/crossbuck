import { describe, expect, test } from "vitest";
import { stripTypes } from "../../src/vite/parse.js";
import { transformPageModule } from "../../src/vite/page-transform.js";
import { moduleShape, type ModuleShape } from "../helpers/module-shape.js";

const pageId = "/project/pages/example.js";

const transformToShape = (code: string, environment: "server" | "client"): ModuleShape => {
  const shape = moduleShape(transformPageModule(pageId, code, environment));
  expect(shape.syntaxErrors).toEqual([]);
  return shape;
};

const tsxPageId = "/project/pages/example.tsx";

const transformTsxToShape = async (code: string, environment: "server" | "client"): Promise<ModuleShape> => {
  const stripped = await stripTypes(tsxPageId, code);
  const shape = moduleShape(transformPageModule(tsxPageId, stripped.code, environment));
  expect(shape.syntaxErrors).toEqual([]);
  return shape;
};

const toClient = (code: string) => transformToShape(code, "client");

const toServer = (code: string) => transformToShape(code, "server");

describe("サーバー向けの変換", () => {
  test("render()に渡したコンポーネントとレイアウトを登録し、ハンドラは残す", () => {
    const code = `
import { render } from "crossbuck";
import { MainLayout } from "../layouts/main";
export const GET = () => render(Page, {}, { layout: MainLayout });
const Page = () => null;
`;
    expect(toServer(code)).toEqual({
      imports: { crossbuck: ["render"], "../layouts/main": ["MainLayout"] },
      exports: ["GET"],
      declarations: ["Page"],
      components: ["MainLayout", "Page"],
      syntaxErrors: [],
    });
  });

  test("renderを別名でimportしても見つける", () => {
    const code = `
import { render as show } from "crossbuck";
export const GET = () => show(Page, {});
const Page = () => null;
`;
    expect(toServer(code).components).toEqual(["Page"]);
  });
});

describe("include", () => {
  test("ブラウザ向けには、includeのexportと、そこに並べたコンポーネントを残す", () => {
    const code = `
import { render } from "crossbuck";
import { AdminLayout, MainLayout } from "../layouts";
export const include = [AdminLayout, MainLayout];
const chooseLayout = (isAdmin) => (isAdmin ? AdminLayout : MainLayout);
export const GET = ({ request }) => render(Page, {}, { layout: chooseLayout(request.headers.has("x-admin")) });
const Page = () => null;
`;
    expect(toClient(code)).toEqual({
      imports: { "../layouts": ["AdminLayout", "MainLayout"] },
      exports: ["include"],
      declarations: ["Page"],
      components: ["Page"],
      syntaxErrors: [],
    });
  });
});

describe("ブラウザ向けの変換", () => {
  test("日本語と絵文字を含むTSXでも、ハンドラと不要な宣言を取り除く", () => {
    const code = `
import { render } from "crossbuck";
const message = "日本語 🧪";
export const GET = () => render(Page, { title: message });
const Page = ({ title }: { title: string }) => <p>{title}</p>;
`;
    const transformed = transformPageModule("/project/pages/example.tsx", code, "client");
    expect(transformed).not.toContain("export const GET");
    expect(transformed).not.toContain('const message = "日本語 🧪";');
    expect(transformed).toContain("const Page = ({ title }: { title: string }) => <p>{title}</p>;");
    expect(transformed).toContain("export const __crossbuckComponents = { Page }");
  });

  test("ハンドラと、ハンドラからしか使われないコードを取り除く", () => {
    const code = `
import { readFile } from "./server-only";
import { redirect, render } from "crossbuck";
import { useState } from "react";
const loadUser = async (id) => JSON.parse(await readFile(id));
export const GET = async ({ params }) => render(Page, { user: await loadUser(params.id) });
export const POST = async () => redirect("/");
const Page = ({ user }) => useState(user);
`;
    expect(toClient(code)).toEqual({
      imports: { react: ["useState"] },
      exports: [],
      declarations: ["Page"],
      components: ["Page"],
      syntaxErrors: [],
    });
  });

  test.each(["GET", "HEAD", "QUERY", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "ALL"])(
    "%s のハンドラと、そこからしか使われないimportを取り除く",
    (method) => {
      const code = `
import { redirect } from "crossbuck";
import { save } from "./server-only";
export const ${method} = async () => redirect(await save());
export const shared = 1;
`;
      expect(toClient(code)).toEqual({
        imports: {},
        exports: ["shared"],
        declarations: [],
        components: undefined,
        syntaxErrors: [],
      });
    },
  );

  test("ハンドラとコンポーネントの両方が使うコードとimportは残す", () => {
    const code = `
import { formatName } from "./format";
import { render } from "crossbuck";
const greeting = (name) => formatName(name);
export const GET = () => render(Page, { name: greeting("server") });
const Page = ({ name }) => greeting(name);
`;
    expect(toClient(code)).toEqual({
      imports: { "./format": ["formatName"] },
      exports: [],
      declarations: ["Page", "greeting"],
      components: ["Page"],
      syntaxErrors: [],
    });
  });

  test("内側のスコープで同じ名前を使っていても、トップレベルのimportは消す", () => {
    const code = `
import { db } from "./db";
import { render } from "crossbuck";
import { format } from "./format";
export const GET = async () => render(Page, { user: await db.find() });
const Page = ({ user }) => { const db = user; return format(db); };
`;
    expect(toClient(code).imports).toEqual({ "./format": ["format"] });
  });

  test("配列の省略要素とオブジェクトのメソッド内でもスコープを区別する", () => {
    const code = `
import { serverOnly, shared } from "./data";
import { render } from "crossbuck";
export const GET = () => render(Page, { value: serverOnly(shared) });
const Page = () => {
  const [, shared] = [0, "local"];
  const view = { value() { return shared; } };
  return view.value();
};
`;
    expect(toClient(code).imports).toEqual({});
  });

  test("オブジェクトのメソッドから参照するトップレベルのimportは残す", () => {
    const code = `
import { serverOnly, shared } from "./data";
import { render } from "crossbuck";
export const GET = () => render(Page, { value: serverOnly(shared) });
const Page = () => {
  const view = { value() { return shared; } };
  return view.value();
};
`;
    expect(toClient(code).imports).toEqual({ "./data": ["shared"] });
  });

  test("元から使われていないimportと副作用だけのimportは残す", () => {
    const code = `
import "./styles.css";
import { unusedFromStart } from "./maybe-side-effect";
import { render } from "crossbuck";
export const GET = () => render(Page, {});
const Page = () => null;
`;
    expect(toClient(code).imports).toEqual({
      "./styles.css": [],
      "./maybe-side-effect": ["unusedFromStart"],
    });
  });

  test("TSXのimportから値を取り除くときは、型だけの指定子も取り除く", async () => {
    const code = `
import { render, type HandlerContext } from "crossbuck";
import { findUser, type User } from "./users";
export const GET = ({ params }: HandlerContext) => render(Page, { user: findUser(params.id) });
const Page = ({ user }: { user: User }) => <p>{user.name}</p>;
`;
    const shape = await transformTsxToShape(code, "client");
    expect(shape.imports).toEqual({});
  });

  test("ハンドラとJSXの要素名の両方で使うimportは残す", async () => {
    const code = `
import { render } from "crossbuck";
import { Markdown } from "./markdown";
import * as UI from "./ui";
import * as icons from "./icons";
import { section } from "./section";
export const GET = () => render(Page, { html: Markdown.toHtml("# hi"), label: UI.label, icon: icons.size, title: section("x") });
const Page = ({ html, label }: { html: string; label: string }) => (
  <section>
    <UI.Button>{label}</UI.Button>
    <icons.outline.Star />
    <Markdown html={html} />
  </section>
);
`;
    const shape = await transformTsxToShape(code, "client");
    expect(shape.imports).toEqual({ "./markdown": ["Markdown"], "./ui": ["UI"], "./icons": ["icons"] });
  });

  test("export { GET } の形とクラスの宣言も扱う", () => {
    const code = `
import { Client } from "./server-client";
import { render } from "crossbuck";
class Repo { load() { return new Client(); } }
const GET = () => render(Page, { x: new Repo().load() });
const shared = 1;
export { GET, shared };
const Page = () => shared;
`;
    expect(toClient(code)).toEqual({
      imports: {},
      exports: ["shared"],
      declarations: ["Page", "shared"],
      components: ["Page"],
      syntaxErrors: [],
    });
  });

  test("ブラウザ向けのコードにNodeの組み込みモジュールが残ればエラーにする", () => {
    const code = `
import { readFileSync } from "node:fs";
import { render } from "crossbuck";
const text = readFileSync("a");
export const GET = () => render(Page, {});
const Page = () => text;
`;
    expect(() => toClient(code)).toThrow("node:fs");
  });

  test("TSXでNodeの組み込みモジュールから型だけをimportしても、取り除いてエラーにしない", async () => {
    const code = `
import { render } from "crossbuck";
import type { Stats } from "node:fs";
import { type IncomingMessage } from "node:http";
export const GET = (request: IncomingMessage): Stats | void => { render(Page, {}); };
const Page = () => <p />;
`;
    const shape = await transformTsxToShape(code, "client");
    expect(shape.imports).toEqual({});
  });

  test("typeを付けずに型としてだけ使うimportも、取り除いてエラーにしない", async () => {
    const code = `
import { render } from "crossbuck";
import { Stats } from "node:fs";
import { db } from "./db";
declare const cached: typeof db;
export const GET = (): Stats | void => { render(Page, { user: db.find() }); };
const Page = () => <p />;
`;
    expect((await transformTsxToShape(code, "client")).imports).toEqual({});
  });

  test.each(["server", "client"] as const)(
    "型を付けてrender()に渡したコンポーネントも登録する（%s）",
    async (environment) => {
      const code = `
import { render } from "crossbuck";
export const GET = () => render(Page as React.ComponentType, {}, { layout: Layout satisfies unknown });
const Page = () => <p />;
const Layout = () => <main />;
`;
      expect((await transformTsxToShape(code, environment)).components).toEqual(["Layout", "Page"]);
    },
  );

  test("ハンドラだけのページは何もimport・export・宣言しない", () => {
    const code = `
import { redirect } from "crossbuck";
export const QUERY = async ({ request }) => redirect(await request.text());
`;
    expect(toClient(code)).toEqual({
      imports: {},
      exports: [],
      declarations: [],
      components: undefined,
      syntaxErrors: [],
    });
  });
});
