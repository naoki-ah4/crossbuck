import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { moduleScriptSources, parseHtml } from "../helpers/html.js";
import { importServerEntry, type ServerEntry } from "../helpers/server-entry.js";
import { build, fixtureConfig, startDevServer, type DevServer } from "../helpers/vite.js";

const state: { devServer: DevServer | undefined; outDir: string; builtEntry: ServerEntry | undefined } = {
  devServer: undefined,
  outDir: "",
  builtEntry: undefined,
};

beforeAll(async () => {
  state.devServer = await startDevServer(fixtureConfig("minimal"));
  state.outDir = await mkdtemp(path.join(tmpdir(), "crossbuck-entries-"));
  vi.stubEnv("NODE_ENV", "production");
  await build(fixtureConfig("minimal"), state.outDir);
  state.builtEntry = await importServerEntry(state.outDir);
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await state.devServer?.close();
  await rm(state.outDir, { recursive: true, force: true });
});

const homeDocument = async (response: Response | Promise<Response> | undefined) => {
  if (!response) {
    throw new Error("server is not ready");
  }
  return parseHtml(await (await response).text());
};

describe("crossbuck()のserverとclient", () => {
  test("devでは、serverに渡したファイルで描画し、clientに渡したファイルを読み込ませる", async () => {
    const document = await homeDocument(state.devServer?.request("/"));
    expect(document.querySelector("h1")?.textContent).toBe("home");
    expect(moduleScriptSources(document)).toEqual([
      "/@vite/client",
      "/@id/virtual:crossbuck/hot-update",
      "/app/entry-client.ts",
    ]);
  });

  test("buildでは、serverに渡したファイルをdist/server/index.jsにし、clientに渡したファイルの出力を読み込ませる", async () => {
    const document = await homeDocument(state.builtEntry?.default.fetch(new Request("http://localhost/")));
    expect(document.querySelector("h1")?.textContent).toBe("home");
    const sources = moduleScriptSources(document);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatch(/^\/assets\/entry-client-[\w-]+\.js$/);
  });
});
