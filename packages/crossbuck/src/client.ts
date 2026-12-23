import {
  Component,
  createElement,
  useEffect,
  useSyncExternalStore,
  type ComponentProps,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { hydrateRoot } from "react-dom/client";
import { TrieRouter } from "hono/router/trie-router";
import type { PageLoaders } from "./app.js";
import { hydratedRoot } from "./client-root.js";
import { toError } from "./error-page.js";
import { requireDocument, type DocumentComponent } from "./document.js";
import {
  documentChildren,
  findComponent,
  hotUpdateEventName,
  navigationHeader,
  pageDataElementId,
  parsePageData,
  type PageData,
} from "./page-module.js";
import { createRoute, isRouteKey, sortRoutes, toRoutePaths } from "./routes.js";

type View = {
  pageData: PageData;
  component: ComponentType<object>;
  layout: ComponentType<object> | undefined;
  pageInstanceKey: string;
};

type HistoryState = {
  scrollY: number;
  entryKey?: string;
};

type NavigateOptions = {
  replace?: boolean;
};

const createViewStore = () => {
  const state: { view: View | undefined; listeners: Set<() => void> } = { view: undefined, listeners: new Set() };
  return {
    get: () => state.view,
    set: (view: View) => {
      state.view = view;
      for (const listener of state.listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      state.listeners.add(listener);
      return () => state.listeners.delete(listener);
    },
  };
};

const viewStore = createViewStore();

type Runtime = {
  loadView: ((pageData: PageData, url: string) => Promise<View>) | undefined;
  hasPage: (pathname: string) => boolean;
  latestNavigationId: number;
  latestRefreshId: number;
  renderingNavigation: boolean;
};

const runtime: Runtime = {
  loadView: undefined,
  hasPage: () => false,
  latestNavigationId: 0,
  latestRefreshId: 0,
  renderingNavigation: false,
};

const toPageInstanceKey = (url: string): string => {
  const { pathname, search } = new URL(url, location.href);
  return pathname + search;
};

const loadViewFrom = async <M>(
  pages: ReadonlyMap<string, () => Promise<M>>,
  pageData: PageData,
  url: string,
): Promise<View> => {
  const load = pages.get(pageData.page);
  if (!load) {
    throw new Error(`${pageData.page} is not included in the pages passed to hydrate()`);
  }
  const page = await load();
  const component = findComponent(page, pageData.component);
  if (!component) {
    throw new Error(`Component ${pageData.component} was not found in ${pageData.page}`);
  }
  const layout = pageData.layout ? findComponent(page, pageData.layout) : undefined;
  if (pageData.layout && !layout) {
    throw new Error(`Layout ${pageData.layout} was not found in ${pageData.page}`);
  }
  return { pageData, component, layout, pageInstanceKey: toPageInstanceKey(url) };
};

type NavigationErrorBoundaryState = {
  thrown: { error: Error; duringNavigation: boolean } | undefined;
};

/** 遷移した先の描画で起きた例外を受け、サーバーにエラー画面を描画させるためにページを読み直す */
class NavigationErrorBoundary extends Component<{ children: ReactNode }, NavigationErrorBoundaryState> {
  override state: NavigationErrorBoundaryState = { thrown: undefined };

  static getDerivedStateFromError<E>(error: E): NavigationErrorBoundaryState {
    return { thrown: { error: toError(error), duringNavigation: runtime.renderingNavigation } };
  }

  override componentDidCatch() {
    if (this.state.thrown?.duringNavigation) {
      location.reload();
    }
  }

  override render() {
    const { thrown } = this.state;
    if (thrown && !thrown.duringNavigation) {
      throw thrown.error;
    }
    return thrown ? null : this.props.children;
  }
}

type RootProps = {
  document: DocumentComponent<object>;
  /** 最初のHTMLに埋め込まれていたページデータ。ハイドレートで同じものを描画する */
  initialPageDataText: string;
};

const Root = ({ document: documentComponent, initialPageDataText }: RootProps) => {
  const view = useSyncExternalStore(viewStore.subscribe, viewStore.get, viewStore.get);
  if (!view) {
    return null;
  }
  const element = createElement(view.component, { key: view.pageInstanceKey, ...view.pageData.props });
  const content = view.layout ? createElement(view.layout, null, element) : element;
  const children = documentChildren(null, initialPageDataText, createElement(NavigationErrorBoundary, null, content));
  return createElement(documentComponent, { ...view.pageData.documentProps, children });
};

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

type NavigationResult =
  | { kind: "page"; view: View; url: string }
  | { kind: "document"; html: string; url: string }
  | { kind: "reload" }
  | { kind: "failed" };

type NavigationSteps = {
  /** 履歴に書き込めたかを返す。Navigation APIのnavigateイベントで止められるとfalse */
  commitHistory: (finalUrl: string) => boolean;
  reload: () => void;
  /** 描画したあとのスクロール。finalUrlは履歴に書き込んだURL */
  scroll: (finalUrl: string) => void;
};

/** fetchの応答のURLにはハッシュが付かないので、リダイレクト先にハッシュがなければ、遷移を始めたURLのハッシュを付ける */
const withRequestedHash = (responseUrl: string, requestedUrl: string): string => {
  const finalUrl = new URL(responseUrl, location.href);
  if (finalUrl.hash === "") {
    finalUrl.hash = new URL(requestedUrl, location.href).hash;
  }
  return finalUrl.href;
};

const requestNavigation = async (url: string): Promise<NavigationResult> => {
  if (!runtime.hasPage(new URL(url, location.href).pathname)) {
    return { kind: "reload" };
  }
  const response = await fetch(url, { headers: { [navigationHeader]: "1" } });
  if (response.headers.has(navigationHeader)) {
    const pageData = parsePageData(await response.json());
    const view = pageData ? await runtime.loadView?.(pageData, response.url) : undefined;
    return view ? { kind: "page", view, url: withRequestedHash(response.url, url) } : { kind: "reload" };
  }
  if (response.headers.get("Content-Type")?.startsWith("text/html")) {
    return { kind: "document", html: await response.text(), url: withRequestedHash(response.url, url) };
  }
  return { kind: "reload" };
};

const replaceDocument = (html: string) => {
  document.open();
  document.write(html);
  document.close();
  window.addEventListener("popstate", () => location.reload());
};

const failedNavigation: NavigationResult = { kind: "failed" };

const renderView = (view: View) => {
  runtime.renderingNavigation = true;
  try {
    flushSync(() => viewStore.set(view));
  } finally {
    runtime.renderingNavigation = false;
  }
};

/** ハンドラを実行し直し、コンポーネントの状態を残したまま、今のページのpropsを新しくする */
const refreshPage = async (): Promise<void> => {
  const refreshId = ++runtime.latestRefreshId;
  const current = viewStore.get();
  const result = await requestNavigation(location.href).catch(() => failedNavigation);
  if (current !== viewStore.get() || refreshId !== runtime.latestRefreshId) {
    return;
  }
  if (
    result.kind === "page" &&
    result.view.pageData.page === current?.pageData.page &&
    result.view.pageInstanceKey === current.pageInstanceKey
  ) {
    renderView(result.view);
    return;
  }
  location.reload();
};

const runNavigation = async (url: string, { commitHistory, reload, scroll }: NavigationSteps): Promise<void> => {
  const navigationId = ++runtime.latestNavigationId;
  const { latestRefreshId } = runtime;
  const result = await requestNavigation(url).catch(() => failedNavigation);
  if (navigationId !== runtime.latestNavigationId) {
    return;
  }
  if (result.kind === "failed") {
    location.assign(url);
    return;
  }
  if (result.kind === "reload") {
    reload();
    return;
  }
  if (!commitHistory(result.url)) {
    return;
  }
  if (result.kind === "document") {
    replaceDocument(result.html);
    return;
  }
  renderView(result.view);
  scroll(result.url);
  const hotUpdatedDuringNavigation = latestRefreshId !== runtime.latestRefreshId;
  if (hotUpdatedDuringNavigation) {
    void refreshPage();
  }
};

const decodeHash = (hash: string): string => {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return hash.slice(1);
  }
};

/** URLのハッシュと同じidの要素があればそこを、なければページの一番上を表示する */
const scrollToHashOrTop = (finalUrl: string) => {
  const { hash } = new URL(finalUrl, location.href);
  const target = hash === "" ? null : document.getElementById(decodeHash(hash));
  if (target) {
    target.scrollIntoView();
  } else {
    window.scrollTo(0, 0);
  }
};

const createHistoryEntryKey = (): string => `${Date.now()}-${Math.random()}`;

const readHistoryEntryKey = <T>(state: T): string | undefined =>
  typeof state === "object" && state !== null && "entryKey" in state && typeof state.entryKey === "string"
    ? state.entryKey
    : undefined;

const rememberScrollPosition = () => {
  const state: HistoryState = { scrollY: window.scrollY };
  history.replaceState(state, "");
};

export const navigate = async (url: string, { replace = false }: NavigateOptions = {}): Promise<void> => {
  if (!viewStore.get()) {
    location.assign(url);
    return;
  }
  rememberScrollPosition();
  await runNavigation(url, {
    commitHistory: (finalUrl) => {
      const state: HistoryState = { scrollY: 0, entryKey: createHistoryEntryKey() };
      if (replace) {
        history.replaceState(state, "", finalUrl);
      } else {
        history.pushState(state, "", finalUrl);
      }
      return readHistoryEntryKey(history.state) === state.entryKey;
    },
    reload: () => location.assign(url),
    scroll: scrollToHashOrTop,
  });
};

const readScrollY = <T>(state: T): number =>
  typeof state === "object" && state !== null && "scrollY" in state && typeof state.scrollY === "number"
    ? state.scrollY
    : 0;

const handlePopState = (event: PopStateEvent) =>
  runNavigation(location.href, {
    commitHistory: () => true,
    reload: () => location.reload(),
    scroll: () => window.scrollTo(0, readScrollY(event.state)),
  });

const isPlainLeftClick = (event: MouseEvent<HTMLAnchorElement>): boolean =>
  !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const isSameDocumentHashLink = (url: URL): boolean =>
  url.hash !== "" && url.pathname === location.pathname && url.search === location.search;

const shouldNavigate = (event: MouseEvent<HTMLAnchorElement>, props: ComponentProps<"a">): boolean => {
  if (!isPlainLeftClick(event) || (props.target && props.target !== "_self") || props.download !== undefined) {
    return false;
  }
  const url = new URL(event.currentTarget.href);
  return url.origin === location.origin && !isSameDocumentHashLink(url);
};

export type LinkProps = ComponentProps<"a"> & {
  href: string;
};

export const Link = ({ onClick, ...props }: LinkProps) =>
  createElement("a", {
    ...props,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (shouldNavigate(event, props)) {
        event.preventDefault();
        void navigate(event.currentTarget.href);
      }
    },
  });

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

const withBasePath = (basePath: string, path: string): string => {
  const base = basePath.replace(/\/$/, "");
  return path === "/" ? base || "/" : `${base}${path}`;
};

/** Honoと同じく、%25をデコードせずにパスをデコードする */
const decodePathname = (pathname: string): string => {
  try {
    return decodeURI(pathname.replaceAll("%25", "%2525"));
  } catch {
    return pathname;
  }
};

const createPageMatcher = (keys: readonly string[], root: string, basePath: string) => {
  const router = new TrieRouter<string>();
  const routes = sortRoutes(keys.filter((key) => isRouteKey(key, root)).map((key) => createRoute(key, root, key)));
  for (const route of routes) {
    for (const path of toRoutePaths(route)) {
      router.add("ALL", withBasePath(basePath, path), route.value);
    }
  }
  return (pathname: string): boolean => router.match("GET", decodePathname(pathname))[0].length > 0;
};

/** ページをハイドレートし、最初の描画が確定したら解決する */
export const hydrate = async <M, P extends object = Record<never, never>>(
  pages: PageLoaders<M>,
  { root, document: documentOption, basePath = "" }: HydrateOptions<P>,
): Promise<void> => {
  const documentComponent = requireDocument(documentOption, "hydrate");
  const pageLoaders = new Map(Object.entries(pages));
  runtime.loadView = (pageData, url) => loadViewFrom(pageLoaders, pageData, url);
  runtime.hasPage = createPageMatcher([...pageLoaders.keys()], root, basePath);
  const initialPageData = readInitialPageData();
  viewStore.set(await runtime.loadView(initialPageData.pageData, location.href));
  history.scrollRestoration = "manual";
  window.addEventListener("popstate", (event) => void handlePopState(event));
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
