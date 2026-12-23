import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { runBuild } from "../../src/build.js";
import { createDevServer } from "../../src/dev.js";
import { errorMessageOf } from "../helpers/errors.js";

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

const output = { directory: "" };

beforeAll(async () => {
  output.directory = await mkdtemp(path.join(tmpdir(), "crossbuck-builtin-"));
});

afterAll(async () => {
  await rm(output.directory, { recursive: true, force: true });
});

describe("ブラウザ向けのコードに残ったNodeの組み込みモジュール", () => {
  test("ページが別のファイル経由でimportしていても、ビルドをエラーにする", async () => {
    const message = await errorMessageOf(() => runBuild({ root: fixture("builtin-import"), outDir: output.directory }));
    expect(message).toContain("node:fs");
    expect(message).toContain(path.join("lib", "file.ts"));
  });

  test("aliasで別のモジュールに置き換わる組み込みモジュール名のimportは、ビルドできる", async () => {
    await expect(runBuild({ root: fixture("builtin-alias"), outDir: output.directory })).resolves.toBeUndefined();
  });

  test("package.jsonのbrowserでfalseにした組み込みモジュールのimportは、ビルドできる", async () => {
    await expect(
      runBuild({ root: fixture("builtin-browser-field"), outDir: output.directory }),
    ).resolves.toBeUndefined();
  });

  test("ハンドラだけで組み込みモジュールを使うページは、devの依存の走査でエラーにしない", async () => {
    const root = fixture("builtin-handler");
    const server = await createDevServer({ root });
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
