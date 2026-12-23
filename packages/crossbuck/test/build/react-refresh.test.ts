import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createDevServer, type DevServer } from "../../src/dev.js";

const root = fileURLToPath(new URL("../fixtures/react-refresh", import.meta.url));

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

describe("Fast Refreshの変換を有効にしたdev", () => {
  test("ブラウザ向けのページには、取り除いたハンドラへの参照を残さない", async () => {
    const code = await transformForClient("/pages/index.tsx");
    expect(code).toContain("$RefreshReg$");
    expect(code).not.toMatch(/\bGET\b/);
  });
});
