import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createBuilder } from "vite";
import { unstable_startWorker } from "wrangler";

const root = fileURLToPath(new URL("../app", import.meta.url));

type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;

const runningWorkers: Worker[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(runningWorkers.splice(0).map((worker) => worker.dispose()));
  await Promise.all(
    ["dist", ".wrangler"].map((directory) => rm(path.join(root, directory), { recursive: true, force: true })),
  );
});

const build = async () => {
  const builder = await createBuilder({ root });
  const { client, ssr } = builder.environments;
  if (!client || !ssr) {
    throw new Error("Vite's client and ssr environments were not found");
  }
  await builder.build(client);
  await builder.build(ssr);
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
});
