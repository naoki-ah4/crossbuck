import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { runBuild } from "../../src/build.js";
import { importServerEntry } from "../helpers/server-entry.js";

const root = fileURLToPath(new URL("../fixtures/build-options", import.meta.url));

const temporaryDirectories: string[] = [];

const createTemporaryDirectory = async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "crossbuck-options-"));
  temporaryDirectories.push(directory);
  return directory;
};

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("build.outDir", () => {
  test("viteの設定のbuild.outDirに出力する", async () => {
    const outDir = await createTemporaryDirectory();
    vi.stubEnv("FIXTURE_OUT_DIR", outDir);
    await runBuild({ root });
    expect(existsSync(path.join(outDir, "server/index.js"))).toBe(true);
    expect(existsSync(path.join(outDir, "client"))).toBe(true);
  });

  test("指定しないときはdist/に出力する", async () => {
    try {
      await runBuild({ root });
      expect(existsSync(path.join(root, "dist/server/index.js"))).toBe(true);
    } finally {
      await rm(path.join(root, "dist"), { recursive: true, force: true });
    }
  });
});

describe("server/node.js", () => {
  test("server/index.jsをimportする", async () => {
    const outDir = await createTemporaryDirectory();
    await runBuild({ root, outDir });
    expect(await readFile(path.join(outDir, "server/node.js"), "utf8")).toMatch(/from\s*["']\.\/index\.js["']/);
  });
});

describe("serveClient", () => {
  const fetchClientAsset = async (outDir: string, basePath = "/") => {
    const [asset] = await readdir(path.join(outDir, "client/assets"));
    const entry = await importServerEntry(outDir);
    return entry.default.fetch(new Request(`http://localhost${basePath}assets/${asset}`));
  };

  test("falseのときは、クライアントの出力を配信しない", async () => {
    const outDir = await createTemporaryDirectory();
    vi.stubEnv("FIXTURE_SERVE_CLIENT", "false");
    await runBuild({ root, outDir });
    expect((await fetchClientAsset(outDir)).status).toBe(404);
  });

  test("既定ではクライアントの出力を配信する", async () => {
    const outDir = await createTemporaryDirectory();
    await runBuild({ root, outDir });
    expect((await fetchClientAsset(outDir)).status).toBe(200);
  });

  test("Viteのbaseを付けたURLで、クライアントの出力を配信する", async () => {
    const outDir = await createTemporaryDirectory();
    vi.stubEnv("FIXTURE_BASE", "/blog/");
    await runBuild({ root, outDir });
    const response = await fetchClientAsset(outDir, "/blog/");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("immutable");
  });

  test("Viteのbaseの末尾に/がなくても、/を足したURLで配信する", async () => {
    const outDir = await createTemporaryDirectory();
    vi.stubEnv("FIXTURE_BASE", "/blog");
    await runBuild({ root, outDir });
    expect((await fetchClientAsset(outDir, "/blog/")).status).toBe(200);
  });

  test("Viteのbaseを指定したときは、baseを付けないURLでは配信しない", async () => {
    const outDir = await createTemporaryDirectory();
    vi.stubEnv("FIXTURE_BASE", "/blog/");
    await runBuild({ root, outDir });
    expect((await fetchClientAsset(outDir)).status).toBe(404);
  });
});
