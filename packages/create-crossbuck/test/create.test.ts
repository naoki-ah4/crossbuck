import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import * as v from "valibot";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProject, isLocalTemplate } from "../src/create.js";

const tarEntry = (name: string, content: string) => {
  const body = Buffer.from(content);
  const header = Buffer.alloc(512);
  header.write(name, 0);
  header.write(body.length.toString(8).padStart(11, "0"), 124);
  header.write("0", 156);
  const padding = Buffer.alloc(Math.ceil(body.length / 512) * 512 - body.length);
  return Buffer.concat([header, body, padding]);
};

const archiveOf = (files: Record<string, string>) =>
  gzipSync(
    Buffer.concat([...Object.entries(files).map(([name, content]) => tarEntry(name, content)), Buffer.alloc(1024)]),
  );

const packageJson = JSON.stringify({
  name: "basic-node",
  dependencies: { crossbuck: "workspace:*", react: "^19.0.0" },
});

const packageJsonSchema = v.object({ name: v.string(), dependencies: v.record(v.string(), v.string()) });

const roots: string[] = [];

const makeRoot = async () => {
  const root = await mkdtemp(join(tmpdir(), "create-crossbuck-"));
  roots.push(root);
  return root;
};

afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const readPackageJson = async (directory: string) =>
  v.parse(packageJsonSchema, JSON.parse(await readFile(join(directory, "package.json"), "utf8")));

describe("isLocalTemplate", () => {
  it.each(["./a", "../a", "/a"])("%s はローカルのパス", (template) => {
    expect(isLocalTemplate(template)).toBe(true);
  });

  it("名前はローカルのパスではない", () => {
    expect(isLocalTemplate("basic-node")).toBe(false);
  });
});

describe("createProject", () => {
  it("create-crossbuck と同じバージョンのタグのアーカイブから examples/<名前> を取り出す", async () => {
    const archive = archiveOf({
      "crossbuck-1.2.3/examples/basic-node/package.json": packageJson,
      "crossbuck-1.2.3/examples/basic-node/pages/index.tsx": "page",
      "crossbuck-1.2.3/examples/other/package.json": "{}",
      "crossbuck-1.2.3/README.md": "readme",
    });
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(archive));
    vi.stubGlobal("fetch", fetchMock);
    const directory = join(await makeRoot(), "my-app");

    await createProject({ directory, template: "basic-node", version: "1.2.3" });

    expect(fetchMock).toHaveBeenCalledWith("https://codeload.github.com/naoki-ah4/crossbuck/tar.gz/refs/tags/v1.2.3");
    expect(await readFile(join(directory, "pages/index.tsx"), "utf8")).toBe("page");
    expect(await readPackageJson(directory)).toEqual({
      name: "my-app",
      dependencies: { crossbuck: "^1.2.3", react: "^19.0.0" },
    });
    await expect(readFile(join(directory, "README.md"))).rejects.toThrow();
  });

  it("存在しないテンプレートはエラーにする", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(archiveOf({ "crossbuck-1.0.0/examples/basic-node/package.json": packageJson }))),
    );

    const directory = join(await makeRoot(), "app");

    await expect(createProject({ directory, template: "nothing", version: "1.0.0" })).rejects.toThrow("nothing");
  });

  it("タグのアーカイブを取得できなければ、バージョンを示してエラーにする", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404, statusText: "Not Found" })),
    );
    const directory = join(await makeRoot(), "app");

    await expect(createProject({ directory, template: "basic-node", version: "1.0.0" })).rejects.toThrow(
      "v1.0.0 のテンプレートの取得に失敗しました: 404 Not Found",
    );
  });

  it("ローカルのテンプレートを使い、node_modules や Workers の生成ファイルは写さない", async () => {
    const root = await makeRoot();
    const template = join(root, "template");
    await mkdir(join(template, "node_modules"), { recursive: true });
    await mkdir(join(template, ".wrangler"), { recursive: true });
    await writeFile(join(template, "node_modules/x"), "x");
    await writeFile(join(template, ".wrangler/state"), "state");
    await writeFile(join(template, "package.json"), packageJson);
    await writeFile(join(template, "server.ts"), "server");
    const directory = join(root, "local-app");

    await createProject({ directory, template, version: "0.1.0" });

    expect(await readFile(join(directory, "server.ts"), "utf8")).toBe("server");
    expect((await readPackageJson(directory)).dependencies.crossbuck).toBe("^0.1.0");
    expect((await readPackageJson(directory)).name).toBe("local-app");
    await expect(readFile(join(directory, "node_modules/x"))).rejects.toThrow();
    await expect(readFile(join(directory, ".wrangler/state"))).rejects.toThrow();
  });

  it("Cloudflare Workers のテンプレートから、独立したプロジェクトを作る", async () => {
    const directory = join(await makeRoot(), "cloudflare-app");
    const template = fileURLToPath(new URL("../../../examples/basic-cloudflare-workers", import.meta.url));

    await createProject({ directory, template, version: "1.2.3" });

    expect((await readPackageJson(directory)).dependencies.crossbuck).toBe("^1.2.3");
    const workerConfig = await readFile(join(directory, "wrangler.jsonc"), "utf8");
    expect(workerConfig).toContain('"$schema": "./node_modules/wrangler/config-schema.json"');
    expect(workerConfig).toContain('"name": "cloudflare-app"');
    expect(workerConfig).toContain('"main"');
    expect(await readFile(join(directory, "vite.config.ts"), "utf8")).toContain("cloudflare");
  });

  it("空でないディレクトリはエラーにする", async () => {
    const directory = join(await makeRoot(), "busy");
    await mkdir(directory);
    await writeFile(join(directory, "file"), "x");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(createProject({ directory, template: "basic-node", version: "1.0.0" })).rejects.toThrow("空");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
