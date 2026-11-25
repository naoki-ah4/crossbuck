import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import type { TestProject } from "vitest/node";
import { runBuild } from "../../src/build.js";
import { importServerEntry } from "../helpers/server-entry.js";

declare module "vitest" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- 型の拡張には interface が要る
  interface ProvidedContext {
    appUrl: string;
  }
}

const root = fileURLToPath(new URL("../fixtures/basic-app", import.meta.url));

const buildInProductionMode = async (outDir: string) => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    await runBuild({ root, outDir });
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
  }
};

export default async (project: TestProject) => {
  const outDir = await mkdtemp(path.join(tmpdir(), "crossbuck-browser-"));
  await buildInProductionMode(outDir);
  const { default: app } = await importServerEntry(outDir);
  const server = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("the fixture app server has no port");
  }
  project.provide("appUrl", `http://127.0.0.1:${address.port}`);

  return async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(outDir, { recursive: true, force: true });
  };
};
