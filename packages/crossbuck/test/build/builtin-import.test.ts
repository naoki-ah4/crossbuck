import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { runBuild } from "../../src/build.js";
import { errorMessageOf } from "../helpers/errors.js";

const root = fileURLToPath(new URL("../fixtures/builtin-import", import.meta.url));

const output = { directory: "" };

beforeAll(async () => {
  output.directory = await mkdtemp(path.join(tmpdir(), "crossbuck-builtin-"));
});

afterAll(async () => {
  await rm(output.directory, { recursive: true, force: true });
});

describe("ブラウザ向けのコードに残ったNodeの組み込みモジュール", () => {
  test("ページが別のファイル経由でimportしていても、ビルドをエラーにする", async () => {
    const message = await errorMessageOf(() => runBuild({ root, outDir: output.directory }));
    expect(message).toContain("node:fs");
    expect(message).toContain(path.join("lib", "file.ts"));
  });
});
