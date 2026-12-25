import { type Rolldown } from "vite";
import { describe, expect, test } from "vitest";
import { findClientEntryOutput } from "../../src/vite/client-entry.js";

type ChunkLinks = { imports?: string[]; dynamicImports?: string[]; facadeModuleId?: string };

const chunk = (
  fileName: string,
  { imports = [], dynamicImports = [], facadeModuleId }: ChunkLinks = {},
): Rolldown.OutputChunk => ({
  type: "chunk",
  code: "",
  name: fileName,
  isEntry: facadeModuleId === "/client.ts",
  exports: [],
  fileName,
  immutable: false,
  modules: {},
  imports,
  dynamicImports,
  facadeModuleId: facadeModuleId ?? null,
  isDynamicEntry: false,
  moduleIds: [],
  map: null,
  sourcemapFileName: null,
  preliminaryFileName: fileName,
});

const bundleOf = (chunks: Rolldown.OutputChunk[]): Rolldown.OutputBundle =>
  Object.fromEntries(chunks.map((output) => [output.fileName, output]));

const pageFiles = {
  isPage: (moduleId: string) => moduleId.startsWith("/pages/"),
  toPageKey: (file: string) => file,
};

const pageChunksOf = (chunks: Rolldown.OutputChunk[]) =>
  findClientEntryOutput(
    bundleOf([
      chunk("client.js", { imports: ["react.js"], facadeModuleId: "/client.ts" }),
      chunk("react.js"),
      ...chunks,
    ]),
    "/client.ts",
    pageFiles,
  )?.pageChunks;

describe("ページごとのチャンクの集め方", () => {
  test("ページのチャンクが静的にimportするチャンクを、その先までたどって、importされる側から並べる", () => {
    const pageChunks = pageChunksOf([
      chunk("index.js", { imports: ["layout.js", "react.js"], facadeModuleId: "/pages/index.tsx" }),
      chunk("layout.js", { imports: ["link.js"] }),
      chunk("link.js"),
      chunk("other.js", { facadeModuleId: "/pages/other.tsx" }),
    ]);
    expect(pageChunks).toEqual({
      "/pages/index.tsx": ["link.js", "layout.js", "react.js", "index.js"],
      "/pages/other.tsx": ["other.js"],
    });
  });

  test("動的にimportするチャンクは含めない", () => {
    const pageChunks = pageChunksOf([
      chunk("index.js", { dynamicImports: ["lazy.js"], facadeModuleId: "/pages/index.tsx" }),
      chunk("lazy.js", { imports: ["lazy-dependency.js"] }),
      chunk("lazy-dependency.js"),
    ]);
    expect(pageChunks).toEqual({ "/pages/index.tsx": ["index.js"] });
  });

  test("チャンクが互いにimportしていても、それぞれを1度だけ含める", () => {
    const pageChunks = pageChunksOf([
      chunk("index.js", { imports: ["a.js"], facadeModuleId: "/pages/index.tsx" }),
      chunk("a.js", { imports: ["b.js"] }),
      chunk("b.js", { imports: ["a.js"] }),
    ]);
    expect(pageChunks).toEqual({ "/pages/index.tsx": ["b.js", "a.js", "index.js"] });
  });
});
