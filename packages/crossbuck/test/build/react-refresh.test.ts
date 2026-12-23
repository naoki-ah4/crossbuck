import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fixtureConfig, startDevServer, type DevServer } from "../helpers/vite.js";

const server: { current: DevServer | undefined } = { current: undefined };

beforeAll(async () => {
  server.current = await startDevServer(fixtureConfig("minimal", { vite: { oxc: { jsx: { refresh: true } } } }));
});

afterAll(async () => {
  await server.current?.close();
});

const transformForClient = async (path: string) => {
  const result = await server.current?.vite.environments.client?.transformRequest(path);
  return result?.code ?? "";
};

describe("Fast Refreshの変換を有効にしたdev", () => {
  test("ブラウザ向けのページには、取り除いたハンドラへの参照を残さない", async () => {
    const code = await transformForClient("/pages/index.tsx");
    expect(code).toContain("$RefreshReg$");
    expect(code).not.toMatch(/\bGET\b/);
  });
});
