import { createBuilder } from "vite";
import { assertCrossbuckPlugin, defaultOutDir } from "./vite-plugin.js";

export type BuildOptions = {
  root?: string;
  outDir?: string;
};

export const runBuild = async ({ root = process.cwd(), outDir = defaultOutDir }: BuildOptions = {}): Promise<void> => {
  const builder = await createBuilder({ root, build: { outDir } });
  assertCrossbuckPlugin(builder.config);
  const { client, ssr } = builder.environments;
  if (!client || !ssr) {
    throw new Error("Vite's client and ssr environments were not found");
  }
  await builder.build(client);
  await builder.build(ssr);
};
