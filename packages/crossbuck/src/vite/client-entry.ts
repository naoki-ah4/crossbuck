import path from "node:path";
import { type Rolldown } from "vite";
import type { ClientEntry } from "../shared/client-entry.js";
import { hotUpdateModuleId } from "./hot-update.js";
import type { PageFiles } from "./page-files.js";
import { toPosixPath } from "./page-matcher.js";

export const toRootRelativePath = (root: string, file: string): string => toPosixPath(path.relative(root, file));

export const devClientEntry = (clientEntry: string): ClientEntry => ({
  modules: ["/@vite/client", `/@id/${hotUpdateModuleId}`, `/${clientEntry}`],
  preloads: [],
  styles: [],
  pageStyles: {},
  pageModules: {},
});

export type ClientEntryOutput = {
  file: string;
  imports: readonly string[];
  css: readonly string[];
  pageCss: Record<string, string[]>;
  pageChunks: Record<string, string[]>;
};

/** チャンクと、それが静的にimportするチャンクをたどって集める。importされる側が先に並ぶ */
const collectStaticChunks = (bundle: Rolldown.OutputBundle, chunk: Rolldown.OutputChunk): Rolldown.OutputChunk[] => {
  const collected: Rolldown.OutputChunk[] = [];
  const visited = new Set<string>();
  const visit = (current: Rolldown.OutputChunk) => {
    if (visited.has(current.fileName)) {
      return;
    }
    visited.add(current.fileName);
    for (const importedFile of current.imports) {
      const imported = bundle[importedFile];
      if (imported?.type === "chunk") {
        visit(imported);
      }
    }
    collected.push(current);
  };
  visit(chunk);
  return collected;
};

const importedCssOf = (chunks: readonly Rolldown.OutputChunk[]): string[] => [
  ...new Set(chunks.flatMap((chunk) => [...(chunk.viteMetadata?.importedCss ?? [])])),
];

export const findClientEntryOutput = (
  bundle: Rolldown.OutputBundle,
  clientEntryFile: string,
  { isPage, toPageKey }: PageFiles,
): ClientEntryOutput | undefined => {
  const chunks = Object.values(bundle).filter((output) => output.type === "chunk");
  const entry = chunks.find((chunk) => chunk.isEntry && chunk.facadeModuleId === clientEntryFile);
  if (!entry) {
    return undefined;
  }
  const pageKeyOf = ({ facadeModuleId }: Rolldown.OutputChunk) =>
    facadeModuleId !== null && isPage(facadeModuleId) ? toPageKey(facadeModuleId) : undefined;
  const pages = chunks.flatMap((chunk) => {
    const key = pageKeyOf(chunk);
    return key === undefined ? [] : [{ key, staticChunks: collectStaticChunks(bundle, chunk) }];
  });
  return {
    file: entry.fileName,
    imports: entry.imports,
    css: importedCssOf(collectStaticChunks(bundle, entry)),
    pageCss: Object.fromEntries(pages.map(({ key, staticChunks }) => [key, importedCssOf(staticChunks)])),
    pageChunks: Object.fromEntries(
      pages.map(({ key, staticChunks }) => [key, staticChunks.map(({ fileName }) => fileName)]),
    ),
  };
};

export const builtClientEntry = (
  { file, imports, css, pageCss, pageChunks }: ClientEntryOutput,
  base: string,
): ClientEntry => {
  const toUrl = (outputFile: string) => `${base}${outputFile}`;
  const toUrlsByPage = (filesByPage: Record<string, string[]>) =>
    Object.fromEntries(Object.entries(filesByPage).map(([key, files]) => [key, files.map(toUrl)]));
  return {
    modules: [toUrl(file)],
    preloads: imports.map(toUrl),
    styles: css.map(toUrl),
    pageStyles: toUrlsByPage(pageCss),
    pageModules: toUrlsByPage(pageChunks),
  };
};

export const clientEntryModule = (clientEntry: ClientEntry): string =>
  `export const clientEntry = ${JSON.stringify(clientEntry)}`;
