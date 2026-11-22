import { existsSync } from "node:fs"
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import type { Manifest } from "vite"
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest"
import { runBuild } from "../../src/build.js"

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

const homeHtml = async () => (await request("/")).text()

const matchedValues = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1] ?? "")

const moduleScriptSources = (html: string) => matchedValues(html, /<script type="module" src="([^"]+)"/g)

const modulePreloadHrefs = (html: string) => matchedValues(html, /<link rel="modulepreload" href="([^"]+)"/g)

const clientAssetContents = async () => {
  const assetsDirectory = path.join(output.directory, "client/assets")
  const files = await readdir(assetsDirectory)
  return Promise.all(files.map((file) => readFile(path.join(assetsDirectory, file), "utf8")))
}

describe("crossbuck build", () => {
  test("dist/server/index.jsはdefault exportのfetchでページを描画する", async () => {
    const response = await request("/users/42")
    expect(response.status).toBe(200)
    expect(await response.text()).toContain("<h1>user <!-- -->42</h1>")
  })

  test("HTMLはmanifestにあるclient.tsの出力だけをmoduleスクリプトとして読み込ませる", async () => {
    const manifest = await readClientManifest()
    expect(moduleScriptSources(await homeHtml())).toEqual([`/${manifest["client.ts"]?.file}`])
  })

  test("HTMLはclient.tsが読み込むチャンクをmodulepreloadで先読みさせる", async () => {
    const manifest = await readClientManifest()
    const importedFiles = (manifest["client.ts"]?.imports ?? []).map((key) => `/${manifest[key]?.file}`)
    expect(importedFiles).not.toEqual([])
    expect(modulePreloadHrefs(await homeHtml())).toEqual(importedFiles)
  })

  test("HTMLはdev用のスクリプトを読み込ませない", async () => {
    const html = await homeHtml()
    expect(html).not.toContain("/@vite/client")
    expect(html).not.toContain('src="/client.ts"')
  })

  test("HTMLが指すファイルはすべてクライアントの出力にある", async () => {
    const html = await homeHtml()
    const referencedUrls = [...moduleScriptSources(html), ...modulePreloadHrefs(html)]
    expect(referencedUrls).not.toEqual([])
    expect(referencedUrls.filter((url) => !existsSync(clientFile(url)))).toEqual([])
  })

  test("manifestはクライアントの出力に含めるが、HTMLからは参照しない", async () => {
    expect(existsSync(clientFile(".vite/manifest.json"))).toBe(true)
    expect(await (await request("/")).text()).not.toContain("manifest")
  })

  test("ブラウザ向けのファイルにサーバー専用のコードを含めない", async () => {
    const contents = await clientAssetContents()
    expect(contents).not.toEqual([])
    expect(contents.some((content) => content.includes("SERVER_ONLY_USERS_MODULE"))).toBe(false)
  })

  test("遷移のリクエストにはページデータのJSONを返し、リダイレクトはそのまま返す", async () => {
    const navigation = { headers: { "X-Crossbuck-Navigation": "1" } }
    expect((await (await request("/users/42", navigation)).json()).component).toBe("UserPage")
    const redirectResponse = await request("/users/me", navigation)
    expect(redirectResponse.status).toBe(303)
    expect(redirectResponse.headers.get("Location")).toBe("/users/1")
  })
})
