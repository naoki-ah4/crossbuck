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
});

export type ClientEntryOutput = {
  file: string;
  imports: readonly string[];
  css: readonly string[];
  pageCss: Record<string, string[]>;
};

/** チャンクと、それが静的にimportするチャンクをたどって、読み込むCSSを集める */
const collectImportedCss = (bundle: Rolldown.OutputBundle, chunk: Rolldown.OutputChunk): string[] => {
  const css = new Set<string>();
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
    for (const cssFile of current.viteMetadata?.importedCss ?? []) {
      css.add(cssFile);
    }
  };
  visit(chunk);
  return [...css];
};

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
  const pageCss = chunks.flatMap((chunk) => {
    const key = pageKeyOf(chunk);
    return key === undefined ? [] : [[key, collectImportedCss(bundle, chunk)] as const];
  });
  return {
    file: entry.fileName,
    imports: entry.imports,
    css: collectImportedCss(bundle, entry),
    pageCss: Object.fromEntries(pageCss),
  };
};

export const builtClientEntry = ({ file, imports, css, pageCss }: ClientEntryOutput, base: string): ClientEntry => {
  const toUrl = (outputFile: string) => `${base}${outputFile}`;
  return {
    modules: [toUrl(file)],
    preloads: imports.map(toUrl),
    styles: css.map(toUrl),
    pageStyles: Object.fromEntries(Object.entries(pageCss).map(([key, files]) => [key, files.map(toUrl)])),
  };
};

export const clientEntryModule = (clientEntry: ClientEntry): string =>
  `export const clientEntry = ${JSON.stringify(clientEntry)}`;
