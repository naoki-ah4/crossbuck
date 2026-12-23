import { createElement, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import { rememberScrollBeforeHashLink } from "./hash-link.js";
import { hydratedRoot } from "./hydrated-root.js";
import { handlePopState } from "./navigate.js";
import { refreshPage } from "./refresh.js";
import { type RootProps, Root } from "./root.js";
import { createRouteMatcher } from "./route-matcher.js";
import { runtime } from "./runtime.js";
import { viewStore, loadViewFrom } from "./view.js";
import { type DocumentComponent, requireDocument } from "../shared/document.js";
import { hotUpdateEventName } from "../shared/hot-update.js";
import { pageDataElementId, type PageData, parsePageData } from "../shared/page-data.js";
import type { PageLoaders } from "../shared/page-exports.js";

const parsePageDataJson = (text: string): PageData | undefined => {
  try {
    return parsePageData(JSON.parse(text));
  } catch {
    return undefined;
  }
};

const readInitialPageData = (): { pageData: PageData; text: string } => {
  const text = document.getElementById(pageDataElementId)?.textContent;
  const pageData = text ? parsePageDataJson(text) : undefined;
  if (!text || !pageData) {
    throw new Error(`The content of #${pageDataElementId} is invalid`);
  }
  return { pageData, text };
};

const HydrationRoot = ({ onHydrated, ...rootProps }: RootProps & { onHydrated: () => void }) => {
  useEffect(() => onHydrated(), [onHydrated]);
  return createElement(Root, rootProps);
};

export type HydrateOptions<P extends object = Record<never, never>> = {
  /** パスを持つページを置くディレクトリ。createAppのrootと同じものを渡す */
  root: string;
  /** createAppに渡したものと同じDocument */
  document: DocumentComponent<P>;
  /** createAppで作ったappを載せたパス。app.route()に渡すものと同じものを渡す */
  basePath?: string;
};

/** ページをハイドレートし、最初の描画が確定したら解決する */
export const hydrate = async <M, P extends object = Record<never, never>>(
  pages: PageLoaders<M>,
  { root, document: documentOption, basePath = "" }: HydrateOptions<P>,
): Promise<void> => {
  const documentComponent = requireDocument(documentOption, "hydrate");
  const pageLoaders = new Map(Object.entries(pages));
  runtime.loadView = (pageData, url) => loadViewFrom(pageLoaders, pageData, url);
  runtime.hasPage = createRouteMatcher([...pageLoaders.keys()], root, basePath);
  const initialPageData = readInitialPageData();
  viewStore.set(await runtime.loadView(initialPageData.pageData, location.href));
  history.scrollRestoration = "manual";
  window.addEventListener("popstate", (event) => void handlePopState(event));
  window.addEventListener("click", rememberScrollBeforeHashLink, { capture: true });
  window.addEventListener(hotUpdateEventName, () => void refreshPage());
  await new Promise<void>((resolve) => {
    hydratedRoot.current = hydrateRoot(
      document,
      createElement(HydrationRoot, {
        document: documentComponent,
        initialPageDataText: initialPageData.text,
        onHydrated: resolve,
      }),
    );
  });
};
