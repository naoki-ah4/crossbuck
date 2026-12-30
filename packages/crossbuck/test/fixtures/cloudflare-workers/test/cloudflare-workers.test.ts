import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { unstable_startWorker } from "wrangler";
import { createBuilder, createServer, type ViteDevServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;

const runningWorkers: Worker[] = [];
const runningServers: ViteDevServer[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(runningWorkers.splice(0).map((worker) => worker.dispose()));
  await Promise.all(runningServers.splice(0).map((server) => server.close()));
  await Promise.all(
    ["dist", ".wrangler"].map((directory) => rm(path.join(root, directory), { recursive: true, force: true })),
  );
});

const build = async () => {
  const builder = await createBuilder({ root });
  await builder.buildApp();
};

const startWorker = async (config: string): Promise<Worker> => {
  const worker = await unstable_startWorker({
    config: path.join(root, config),
    dev: { server: { port: 0 }, inspector: false, logLevel: "none" },
  });
  runningWorkers.push(worker);
  await worker.ready;
  return worker;
};

const request = async (worker: Worker, pathname: string) => {
  const response = await worker.fetch(new URL(pathname, await worker.url).href);
  return { status: response.status, body: await response.text() };
};

const firstClientAsset = async () => {
  const [asset] = await readdir(path.join(root, "dist/client/assets"));
  if (!asset) {
    throw new Error("the client output has no assets");
  }
  return asset;
};

const expectWorkerServesApp = async (worker: Worker) => {
  const page = await request(worker, "/");
  expect(page.status).toBe(200);
  expect(page.body).toContain("<h1>home</h1>");
  const asset = await firstClientAsset();
  const assetResponse = await request(worker, `/assets/${asset}`);
  expect(assetResponse.status).toBe(200);
  expect(assetResponse.body).toBe(await readFile(path.join(root, "dist/client/assets", asset), "utf8"));
};

const startDevServer = async (): Promise<ViteDevServer> => {
  const server = await createServer({ root, server: { port: 0 } });
  runningServers.push(server);
  await server.listen();
  return server;
};

const devServerUrl = (server: ViteDevServer) => {
  const [url] = server.resolvedUrls?.local ?? [];
  if (!url) {
    throw new Error("the dev server has no URL");
  }
  return url;
};

describe("Cloudflare Workers", () => {
  test("server/index.jsをwranglerのmainに渡すと、workerdでページとdist/clientのファイルを返す", async () => {
    await build();
    await expectWorkerServesApp(await startWorker("wrangler.json"));
  });

  test("@cloudflare/vite-pluginと組み合わせてビルドすると、workerdでページとdist/clientのファイルを返す", async () => {
    vi.stubEnv("FIXTURE_CLOUDFLARE_PLUGIN", "true");
    await build();
    await expectWorkerServesApp(await startWorker("dist/server/wrangler.json"));
  });

  test("devServerをfalseにすると、開発サーバーでも@cloudflare/vite-pluginがworkerdでページを返す", async () => {
    vi.stubEnv("FIXTURE_CLOUDFLARE_PLUGIN", "true");
    const server = await startDevServer();
    const response = await fetch(devServerUrl(server));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<h1>home</h1>");
  });

  test("devServerをfalseにしても、pagesファイルを保存するとページの一覧を読み直す", async () => {
    vi.stubEnv("FIXTURE_CLOUDFLARE_PLUGIN", "true");
    const server = await startDevServer();
    const client = server.environments.client;
    if (!client) {
      throw new Error("the client environment was not found");
    }
    const pagesFile = path.join(root, "pages.tsx");
    const original = await readFile(pagesFile, "utf8");
    try {
      await writeFile(pagesFile, original.replace('"/pages/**/*.tsx"', '["/pages/**/*.tsx", "/more/**/*.tsx"]'));
      server.watcher.emit("change", pagesFile);
      await vi.waitFor(async () => {
        const result = await client.transformRequest("/more/about.tsx");
        expect(result?.code).not.toContain("GET");
      });
    } finally {
      await writeFile(pagesFile, original);
    }
  });
});
