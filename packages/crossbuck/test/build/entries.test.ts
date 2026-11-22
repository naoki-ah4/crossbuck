import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import type { Manifest } from "vite"
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest"
import { runBuild } from "../../src/build.js"
import { createDevServer, type DevServer } from "../../src/dev.js"
import { moduleScriptSources, parseHtml } from "../helpers/html.js"

type ServerEntry = {
  default: {
    fetch: (request: Request) => Response | Promise<Response>
  }
}

const root = fileURLToPath(new URL("../fixtures/custom-entries", import.meta.url))

const state: { devServer: DevServer | undefined; outDir: string; builtEntry: ServerEntry | undefined } = {
  devServer: undefined,
  outDir: "",
  builtEntry: undefined,
}

beforeAll(async () => {
  state.devServer = await createDevServer({ root })
  state.outDir = await mkdtemp(path.join(tmpdir(), "crossbuck-entries-"))
  vi.stubEnv("NODE_ENV", "production")
  await runBuild({ root, outDir: state.outDir })
  state.builtEntry = await import(pathToFileURL(path.join(state.outDir, "server/index.js")).href)
  vi.unstubAllEnvs()
})

afterAll(async () => {
  await state.devServer?.close()
  await rm(state.outDir, { recursive: true, force: true })
})

const homeDocument = async (fetch: ((request: Request) => Response | Promise<Response>) | undefined) => {
  if (!fetch) {
    throw new Error("server is not ready")
  }
  return parseHtml(await (await fetch(new Request("http://localhost/"))).text())
}

describe("crossbuck()のserverとclient", () => {
  test("devでは、serverに渡したファイルで描画し、clientに渡したファイルを読み込ませる", async () => {
    const document = await homeDocument(state.devServer?.fetch)
    expect(document.querySelector("h1")?.textContent).toBe("home")
    expect(moduleScriptSources(document)).toEqual(["/@vite/client", "/app/entry-client.ts"])
  })

  test("buildでは、serverに渡したファイルをdist/server/index.jsにし、clientに渡したファイルの出力を読み込ませる", async () => {
    const manifest: Manifest = JSON.parse(await readFile(path.join(state.outDir, "client/.vite/manifest.json"), "utf8"))
    const document = await homeDocument(state.builtEntry?.default.fetch)
    expect(document.querySelector("h1")?.textContent).toBe("home")
    expect(moduleScriptSources(document)).toEqual([`/${manifest["app/entry-client.ts"]?.file}`])
  })
})
