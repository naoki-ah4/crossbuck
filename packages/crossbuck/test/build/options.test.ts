import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { build, fixture, fixtureConfig } from "../helpers/vite.js";

const root = fixture("minimal");

const temporaryDirectories: string[] = [];

const createTemporaryDirectory = async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "crossbuck-options-"));
  temporaryDirectories.push(directory);
  return directory;
};

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("build.outDir", () => {
  test("viteの設定のbuild.outDirに出力する", async () => {
    const outDir = await createTemporaryDirectory();
    await build(fixtureConfig("minimal", { vite: { build: { outDir } } }));
    expect(existsSync(path.join(outDir, "server/index.js"))).toBe(true);
    expect(existsSync(path.join(outDir, "client"))).toBe(true);
  });

  test("指定しないときはdist/に出力する", async () => {
    try {
      await build(fixtureConfig("minimal"));
      expect(existsSync(path.join(root, "dist/server/index.js"))).toBe(true);
    } finally {
      await rm(path.join(root, "dist"), { recursive: true, force: true });
    }
  });
});
