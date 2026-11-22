import { existsSync } from "node:fs"
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import type { Manifest } from "vite"
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest"
import { runBuild } from "../../src/build.js"
import { modulePreloadHrefs, moduleScriptSources, parseHtml } from "../helpers/html.js"

type ServerEntry = {
  default: {
    fetch: (request: Request) => Response | Promise<Response>
  }
}

const root = fileURLToPath(new URL("../fixtures/basic-app", import.meta.url))

const output: { directory: string; entry: ServerEntry | undefined } = { directory: "", entry: undefined }

beforeAll(async () => {
  output.directory = await mkdtemp(path.join(tmpdir(), "crossbuck-build-"))
  vi.stubEnv("NODE_ENV", "production")
  await runBuild({ root, outDir: output.directory })
  output.entry = await import(pathToFileURL(path.join(output.directory, "server/index.js")).href)
  vi.unstubAllEnvs()
})

afterAll(async () => {
  await rm(output.directory, { recursive: true, force: true })
})

const request = async (pathname: string, init?: RequestInit) => {
  if (!output.entry) {
    throw new Error("server entry was not built")
  }
  return output.entry.default.fetch(new Request(`http://localhost${pathname}`, init))
}

const clientFile = (url: string) => path.join(output.directory, "client", url)

const readClientManifest = async (): Promise<Manifest> =>
  JSON.parse(await readFile(clientFile(".vite/manifest.json"), "utf8"))

const homeDocument = async () => parseHtml(await (await request("/")).text())

const clientAssetContents = async () => {
  const assetsDirectory = path.join(output.directory, "client/assets")
  const files = await readdir(assetsDirectory)
  return Promise.all(files.map((file) => readFile(path.join(assetsDirectory, file), "utf8")))
}

describe("crossbuck build", () => {
  test("dist/server/index.jsはdefault exportのfetchでページを描画する", async () => {
    const response = await request("/users/42")
    expect(response.status).toBe(200)
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("user 42")
  })

  test("HTMLはmanifestにあるclient.tsの出力だけをmoduleスクリプトとして読み込ませる", async () => {
    const manifest = await readClientManifest()
    expect(moduleScriptSources(await homeDocument())).toEqual([`/${manifest["client.ts"]?.file}`])
  })

  test("HTMLはclient.tsが読み込むチャンクをmodulepreloadで先読みさせる", async () => {
    const manifest = await readClientManifest()
    const importedFiles = (manifest["client.ts"]?.imports ?? []).map((key) => `/${manifest[key]?.file}`)
    expect(importedFiles).not.toEqual([])
    expect(modulePreloadHrefs(await homeDocument()).toSorted()).toEqual(importedFiles.toSorted())
  })

  test("HTMLが指すファイルはすべてクライアントの出力にある", async () => {
    const document = await homeDocument()
    const referencedUrls = [...moduleScriptSources(document), ...modulePreloadHrefs(document)]
    expect(referencedUrls).not.toEqual([])
    expect(referencedUrls.filter((url) => !existsSync(clientFile(url)))).toEqual([])
  })

  test("manifestはクライアントの出力に含めるが、HTMLからは参照しない", async () => {
    expect(existsSync(clientFile(".vite/manifest.json"))).toBe(true)
    const document = await homeDocument()
    expect([...document.querySelectorAll('[src*="manifest"], [href*="manifest"]')]).toEqual([])
  })

  test("crossbuckをimportしていないページでも、ハンドラをブラウザ向けのファイルに含めない", async () => {
    const contents = await clientAssetContents()
    expect(contents.some((content) => content.includes("<title>plain</title>"))).toBe(false)
  })

  test("ブラウザ向けのファイルにサーバー専用のコードを含めない", async () => {
    const contents = await clientAssetContents()
    expect(contents).not.toEqual([])
    expect(contents.some((content) => content.includes("SERVER_ONLY_USERS_MODULE"))).toBe(false)
  })

  test("どのページにも一致しなければ、errorに指定したエラー画面を404で表示する", async () => {
    const response = await request("/nope")
    expect(response.status).toBe(404)
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("error 404")
  })

  test("エラー画面のモジュールもブラウザ向けに出力する", async () => {
    const manifest = await readClientManifest()
    expect(manifest["errors/error.tsx"]?.file).toBeDefined()
  })

  test("遷移のリクエストにはページデータのJSONを返し、リダイレクトはそのまま返す", async () => {
    const navigation = { headers: { "X-Crossbuck-Navigation": "1" } }
    expect((await (await request("/users/42", navigation)).json()).component).toBe("UserPage")
    const redirectResponse = await request("/users/me", navigation)
    expect(redirectResponse.status).toBe(303)
    expect(redirectResponse.headers.get("Location")).toBe("/users/1")
  })
})
