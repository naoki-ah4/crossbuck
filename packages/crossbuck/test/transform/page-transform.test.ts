import { parseSync } from "vite"
import { describe, expect, test } from "vitest"
import { transformPageModule } from "../../src/page-transform.js"

const pageId = "/project/pages/example.js"

const syntaxErrorsOf = (code: string) => parseSync(pageId, code, { lang: "js" }).errors.map((error) => error.message)

const transformWithValidSyntax = (code: string, environment: "server" | "client") => {
  const result = transformPageModule(pageId, code, environment)
  expect(syntaxErrorsOf(result)).toEqual([])
  return result
}

const toClient = (code: string) => transformWithValidSyntax(code, "client")

const toServer = (code: string) => transformWithValidSyntax(code, "server")

describe("サーバー向けの変換", () => {
  test("render()に渡したコンポーネントとレイアウトをexportに足し、ハンドラは残す", () => {
    const code = `
import { render } from "crossbuck";
import { MainLayout } from "../layouts/main";
export const GET = () => render(Page, {}, { layout: MainLayout });
const Page = () => null;
`
    const result = toServer(code)
    expect(result).toContain("export const GET")
    expect(result).toContain("export const __crossbuckComponents = { Page, MainLayout };")
  })

  test("renderを別名でimportしても見つける", () => {
    const code = `
import { render as show } from "crossbuck";
export const GET = () => show(Page, {});
const Page = () => null;
`
    expect(toServer(code)).toContain("export const __crossbuckComponents = { Page };")
  })
})

describe("ブラウザ向けの変換", () => {
  test("ハンドラと、ハンドラからしか使われないコードを取り除く", () => {
    const code = `
import { readFile } from "./server-only";
import { redirect, render } from "crossbuck";
import { useState } from "react";
const loadUser = async (id) => JSON.parse(await readFile(id));
export const GET = async ({ params }) => render(Page, { user: await loadUser(params.id) });
export const POST = async () => redirect("/");
const Page = ({ user }) => useState(user);
`
    const result = toClient(code)
    expect(result).not.toMatch(/GET|POST|loadUser|readFile|server-only|from "crossbuck"/)
    expect(result).toContain(`import { useState } from "react";`)
    expect(result).toContain("export const __crossbuckComponents = { Page };")
  })

  test.each(["GET", "QUERY", "POST", "PUT", "PATCH", "DELETE"])(
    "%s のハンドラと、そこからしか使われないimportを取り除く",
    (method) => {
      const code = `
import { save } from "./server-only";
export const ${method} = async () => save();
export const shared = 1;
`
      const result = toClient(code)
      expect(result).not.toContain(method)
      expect(result).not.toContain("server-only")
      expect(result).toContain("export const shared = 1;")
    },
  )

  test("ハンドラとコンポーネントの両方が使うコードとimportは残す", () => {
    const code = `
import { formatName } from "./format";
import { render } from "crossbuck";
const greeting = (name) => formatName(name);
export const GET = () => render(Page, { name: greeting("server") });
const Page = ({ name }) => greeting(name);
`
    const result = toClient(code)
    expect(result).not.toContain("export const GET")
    expect(result).toContain(`import { formatName } from "./format";`)
    expect(result).toContain("const greeting = (name) => formatName(name);")
  })

  test("内側のスコープで同じ名前を使っていても、トップレベルのimportは消す", () => {
    const code = `
import { db } from "./db";
import { render } from "crossbuck";
import { format } from "./format";
export const GET = async () => render(Page, { user: await db.find() });
const Page = ({ user }) => { const db = user; return format(db); };
`
    const result = toClient(code)
    expect(result).not.toContain(`"./db"`)
    expect(result).toContain(`import { format } from "./format";`)
  })

  test("元から使われていないimportと副作用だけのimportは残す", () => {
    const code = `
import "./styles.css";
import { unusedFromStart } from "./maybe-side-effect";
import { render } from "crossbuck";
export const GET = () => render(Page, {});
const Page = () => null;
`
    const result = toClient(code)
    expect(result).toContain(`import "./styles.css";`)
    expect(result).toContain(`import { unusedFromStart } from "./maybe-side-effect";`)
  })

  test("export { GET } の形とクラスの宣言も扱う", () => {
    const code = `
import { Client } from "./server-client";
import { render } from "crossbuck";
class Repo { load() { return new Client(); } }
const GET = () => render(Page, { x: new Repo().load() });
const shared = 1;
export { GET, shared };
const Page = () => shared;
`
    const result = toClient(code)
    expect(result).not.toMatch(/GET|Repo|server-client/)
    expect(result).toContain("export { shared };")
  })

  test("ブラウザ向けのコードにNodeの組み込みモジュールが残ればエラーにする", () => {
    const code = `
import { readFileSync } from "node:fs";
import { render } from "crossbuck";
const text = readFileSync("a");
export const GET = () => render(Page, {});
const Page = () => text;
`
    expect(() => toClient(code)).toThrow("node:fs")
  })

  test("ハンドラだけのページは空になる", () => {
    const code = `
import { json } from "crossbuck";
export const QUERY = async ({ request }) => json(await request.text());
`
    expect(toClient(code).trim()).toBe("")
  })
})
