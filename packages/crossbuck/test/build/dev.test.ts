import path from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { isRunnableDevEnvironment } from "vite";
import { moduleScriptSources, parseHtml } from "../helpers/html.js";
import { moduleShape, registeredComponentNames } from "../helpers/module-shape.js";
import { basicAppConfig, fixture, startDevServer, type DevServer } from "../helpers/vite.js";

const root = fixture("basic-app");

const server: { current: DevServer | undefined } = { current: undefined };

beforeAll(async () => {
  server.current = await startDevServer(basicAppConfig());
});

afterAll(async () => {
  await server.current?.close();
});

const request = async (path: string, init?: RequestInit) => {
  if (!server.current) {
    throw new Error("dev server is not running");
  }
  return server.current.request(path, init);
};

const transformForClient = async (path: string) => {
  const result = await server.current?.vite.environments.client?.transformRequest(path);
  return result?.code ?? "";
};

const isFullReload = <Payload>(payload: Payload) =>
  typeof payload === "object" && payload !== null && "type" in payload && payload.type === "full-reload";

describe("vite dev", () => {
  test("server.tsのfetchでページを描画し、Viteのクライアントとclient.tsを読み込ませる", async () => {
    const response = await request("/users/42");
    const document = parseHtml(await response.text());
    expect(response.status).toBe(200);
    expect(document.querySelector("h1")?.textContent).toBe("user 42");
    expect(moduleScriptSources(document)).toEqual(["/@vite/client", "/@id/virtual:crossbuck/hot-update", "/client.ts"]);
  });

  test("ブラウザ向けのページからハンドラとサーバー専用のimportを取り除く", async () => {
    const shape = moduleShape(await transformForClient("/pages/users/[id].tsx"));
    expect(shape.exports).toEqual([]);
    expect(shape.components).toEqual(["MainLayout", "UserPage"]);
    expect(Object.keys(shape.imports).filter((source) => source.includes("lib/users"))).toEqual([]);
    expect(Object.values(shape.imports).flat()).not.toContain("findUserName");
  });

  test("pages/の外のエラー画面も、ブラウザ向けにハンドラとサーバー専用のimportを取り除く", async () => {
    const shape = moduleShape(await transformForClient("/errors/error.tsx"));
    expect(shape.exports).toEqual([]);
    expect(shape.components).toEqual(["ErrorPage"]);
    expect(Object.keys(shape.imports).filter((source) => source.includes("lib/users"))).toEqual([]);
  });

  test.each([
    ["/chosen-layout", "include[0]"],
    ["/chosen-layout?plain", "include[1]"],
  ])("includeに並べたレイアウトは、実行時に選んでも特定できる（%s）", async (path, layout) => {
    const response = await request(path, { headers: { "X-Crossbuck-Navigation": "1" } });
    expect(await response.json()).toMatchObject({ component: "ChosenLayoutPage", layout });
  });

  test("どのページにも一致しなければ、errorに指定したエラー画面を404で表示する", async () => {
    const response = await request("/nope");
    expect(response.status).toBe(404);
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("error 404");
  });

  test("サーバー向けのページにはハンドラを残し、コンポーネントを登録する", async () => {
    const ssr = server.current?.vite.environments.ssr;
    if (!ssr || !isRunnableDevEnvironment(ssr)) {
      throw new Error("the ssr environment cannot run modules");
    }
    const pageModule = await ssr.runner.import<Record<string, object>>("/pages/users/[id].tsx");
    expect(typeof pageModule.GET).toBe("function");
    expect(registeredComponentNames(pageModule)).toEqual(["MainLayout", "UserPage"]);
  });

  test("ハンドラだけが使うファイルを保存すると、ブラウザを読み直させる", async () => {
    const vite = server.current?.vite;
    const client = vite?.environments.client;
    if (!vite || !client) {
      throw new Error("dev server is not running");
    }
    await request("/users/42");
    const send = vi.spyOn(client.hot, "send");
    try {
      vite.watcher.emit("change", path.join(root, "lib/users.ts"));
      await vi.waitFor(() => {
        expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "full-reload" }));
      });
    } finally {
      send.mockRestore();
    }
  });

  test("ブラウザでも使うファイルを保存したときは、Viteの読み直しだけを送る", async () => {
    const vite = server.current?.vite;
    const client = vite?.environments.client;
    if (!vite || !client) {
      throw new Error("dev server is not running");
    }
    await request("/users/42");
    await transformForClient("/layouts/main.tsx");
    const send = vi.spyOn(client.hot, "send");
    try {
      vite.watcher.emit("change", path.join(root, "layouts/main.tsx"));
      await vi.waitFor(() => {
        expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "full-reload" }));
      });
      expect(send.mock.calls.filter(([payload]) => isFullReload(payload))).toHaveLength(1);
    } finally {
      send.mockRestore();
    }
  });
});
