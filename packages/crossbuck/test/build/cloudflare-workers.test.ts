import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { unstable_startWorker } from "wrangler";
import { runBuild } from "../../src/build.js";
import { parseHtml } from "../helpers/html.js";

const root = fileURLToPath(new URL("../fixtures/cloudflare-workers", import.meta.url));

type Worker = Awaited<ReturnType<typeof unstable_startWorker>>;

const runningWorkers: Worker[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(runningWorkers.splice(0).map((worker) => worker.dispose()));
  await Promise.all(
    ["dist", ".wrangler"].map((directory) => rm(path.join(root, directory), { recursive: true, force: true })),
  );
});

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
  expect(parseHtml(page.body).querySelector("h1")?.textContent).toBe("home");
  const asset = await firstClientAsset();
  const assetResponse = await request(worker, `/assets/${asset}`);
  expect(assetResponse.status).toBe(200);
  expect(assetResponse.body).toBe(await readFile(path.join(root, "dist/client/assets", asset), "utf8"));
};

describe("Cloudflare Workers", () => {
  test("server/index.jsをwranglerのmainに渡すと、workerdでページとdist/clientのファイルを返す", async () => {
    await runBuild({ root });
    await expectWorkerServesApp(await startWorker("wrangler.json"));
  });

  test("@cloudflare/vite-pluginと組み合わせてビルドすると、workerdでページとdist/clientのファイルを返す", async () => {
    vi.stubEnv("FIXTURE_CLOUDFLARE_PLUGIN", "true");
    await runBuild({ root });
    await expectWorkerServesApp(await startWorker("dist/server/wrangler.json"));
  });
});
