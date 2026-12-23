import { readFile } from "node:fs/promises";
import { type PageMatcher, createPageMatcher, type PageKeyResolver, createPageKeyResolver } from "./page-matcher.js";
import { readPagePatterns } from "./page-patterns.js";

const readPagesFile = async (pagesFile: string): Promise<string> => {
  try {
    return await readFile(pagesFile, "utf8");
  } catch {
    throw new Error(`The pages file ${pagesFile} given to crossbuck() was not found`);
  }
};

export type PageFiles = {
  isPage: PageMatcher;
  toPageKey: PageKeyResolver;
};

export const loadPageFiles = async (pagesFile: string, root: string): Promise<PageFiles> => {
  const patterns = readPagePatterns(await readPagesFile(pagesFile), pagesFile);
  return {
    isPage: createPageMatcher(patterns, root, pagesFile),
    toPageKey: createPageKeyResolver(patterns, root, pagesFile),
  };
};
