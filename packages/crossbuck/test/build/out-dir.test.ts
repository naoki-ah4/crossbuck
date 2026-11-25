import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { runBuild } from "../../src/build.js";
import { createProductionServer } from "../../src/start.js";

const fixtureRoot = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

const configuredRoot = fixtureRoot("custom-out-dir");
const defaultRoot = fixtureRoot("custom-entries");
const configuredOutput = path.join(configuredRoot, "built");
const defaultOutput = path.join(defaultRoot, "dist");

const buildInProductionMode = async (root: string) => {
  vi.stubEnv("NODE_ENV", "production");
  try {
    await runBuild({ root });
  } finally {
    vi.unstubAllEnvs();
  }
};

const removeOutputs = () =>
  Promise.all([configuredOutput, defaultOutput].map((directory) => rm(directory, { recursive: true, force: true })));

beforeAll(async () => {
  await removeOutputs();
  await buildInProductionMode(configuredRoot);
  await buildInProductionMode(defaultRoot);
});

afterAll(removeOutputs);

describe("build.outDir", () => {
  test("crossbuck buildは、build.outDirに指定したディレクトリに出力する", () => {
    expect(existsSync(path.join(configuredOutput, "server/index.js"))).toBe(true);
    expect(existsSync(path.join(configuredOutput, "client"))).toBe(true);
    expect(existsSync(path.join(configuredRoot, "dist"))).toBe(false);
  });

  test("crossbuck startは、build.outDirに出力したものを起動する", async () => {
    const server = await createProductionServer({ root: configuredRoot });
    try {
      const response = await new Promise<Response>((resolve) => {
        server.listen(0, "127.0.0.1", () => {
          const address = server.address();
          if (typeof address !== "object" || address === null) {
            throw new Error("the server has no port");
          }
          resolve(fetch(`http://127.0.0.1:${address.port}/`));
        });
      });
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("<h1>home</h1>");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test("指定しないときは、dist/に出力する", () => {
    expect(existsSync(path.join(defaultOutput, "server/index.js"))).toBe(true);
    expect(existsSync(path.join(defaultOutput, "client"))).toBe(true);
  });
});
