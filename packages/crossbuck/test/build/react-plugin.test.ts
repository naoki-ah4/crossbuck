import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createDevServer, type DevServer } from "../../src/dev.js";
import { moduleScriptSources, parseHtml } from "../helpers/html.js";

const root = fileURLToPath(new URL("../fixtures/react-plugin", import.meta.url));

const server: { current: DevServer | undefined } = { current: undefined };

beforeAll(async () => {
  server.current = await createDevServer({ root });
});

afterAll(async () => {
  await server.current?.close();
});

const transformForClient = async (path: string) => {
  const result = await server.current?.vite.environments.client?.transformRequest(path);
  return result?.code ?? "";
};

describe("@vitejs/plugin-reactを入れたdev", () => {
  test("Fast Refreshの準備をするモジュールを、clientに渡したファイルより先に読み込ませる", async () => {
    const response = await server.current?.fetch(new Request("http://localhost/"));
    const document = parseHtml((await response?.text()) ?? "");
    expect(moduleScriptSources(document)).toEqual([
      "/@vite/client",
      "/@id/@vitejs/plugin-react/preamble",
      "/app/entry-client.ts",
    ]);
  });

  test("準備をするモジュールは、ページのモジュールが使うReact Refreshのフックを用意する", async () => {
    expect(await transformForClient("@vitejs/plugin-react/preamble")).toContain("injectIntoGlobalHook(window)");
    expect(await transformForClient("/pages/index.tsx")).toContain("$RefreshReg$");
  });

  test("ブラウザ向けのページには、取り除いたハンドラへの参照を残さない", async () => {
    expect(await transformForClient("/pages/index.tsx")).not.toMatch(/\bGET\b/);
  });
});
