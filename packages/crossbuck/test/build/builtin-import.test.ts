import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { build, fixture, fixtureConfig, startDevServer } from "../helpers/vite.js";

const fsShim = path.join(fixture("builtin-alias"), "lib/fs-shim.ts");

const output = { directory: "" };

beforeAll(async () => {
  output.directory = await mkdtemp(path.join(tmpdir(), "crossbuck-builtin-"));
});

afterAll(async () => {
  await rm(output.directory, { recursive: true, force: true });
});

describe("ブラウザ向けのコードに残ったNodeの組み込みモジュール", () => {
  test("ページが別のファイル経由でimportしていても、ビルドをエラーにする", async () => {
    await expect(build(fixtureConfig("builtin-import"), output.directory)).rejects.toThrow();
  });

  test("aliasで別のモジュールに置き換わる組み込みモジュール名のimportは、ビルドできる", async () => {
    const config = fixtureConfig("builtin-alias", {
      vite: { resolve: { alias: [{ find: /^fs$/, replacement: fsShim }] } },
    });
    await expect(build(config, output.directory)).resolves.toBeUndefined();
  });

  test("package.jsonのbrowserでfalseにした組み込みモジュールのimportは、ビルドできる", async () => {
    await expect(build(fixtureConfig("builtin-browser-field"), output.directory)).resolves.toBeUndefined();
  });

  test("ハンドラだけで組み込みモジュールを使うページは、devの依存の走査でエラーにしない", async () => {
    const root = fixture("builtin-handler");
    const server = await startDevServer(fixtureConfig("builtin-handler"));
    try {
      const scanOptions = { kind: "import-statement", scan: true } as const;
      const resolveForScan = server.vite.environments.client?.pluginContainer.resolveId(
        "node:fs",
        path.join(root, "pages", "file.tsx"),
        scanOptions,
      );
      await expect(resolveForScan).resolves.toBeDefined();
    } finally {
      await server.close();
    }
  });
});
