import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { TestProject } from "vitest/node";
import { importServerEntry } from "../helpers/server-entry.js";
import { basicAppConfig, build } from "../helpers/vite.js";

declare module "vitest" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- 型の拡張には interface が要る
  interface ProvidedContext {
    appUrl: string;
  }
}

const buildInProductionMode = async (outDir: string) => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    await build(basicAppConfig(), outDir);
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
  }
};

export default async (project: TestProject) => {
  const outDir = await mkdtemp(path.join(tmpdir(), "crossbuck-browser-"));
  await buildInProductionMode(outDir);
  const { default: built } = await importServerEntry(outDir);
  const app = new Hono();
  app.use(serveStatic({ root: path.relative(process.cwd(), path.join(outDir, "client")) }));
  app.all("*", (c) => built.fetch(c.req.raw));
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
