import { afterEach, beforeEach, vi } from "vitest";
import { hydrate } from "crossbuck/client";
import { Hono } from "hono";
import {
  createApp,
  crossbuckNotFoundHandler,
  type AppOptions,
  type DocumentComponent,
  type DocumentPropsResolver,
  type PageLoaders,
} from "crossbuck";
import { unmountHydratedRoot } from "../../src/client/hydrated-root.js";
import { TestDocument } from "./document.js";

type RegisteredListener = {
  type: string;
  listener: EventListenerOrEventListenerObject;
};

const maxRedirects = 20;

const isRedirect = (response: Response): boolean =>
  response.status >= 300 && response.status < 400 && response.headers.has("Location");

const toUrl = (input: string | URL | Request): string => (input instanceof Request ? input.url : String(input));

type TestDocumentOptions<P extends object> =
  | { document?: undefined; documentProps?: undefined }
  | { document: DocumentComponent<P>; documentProps: DocumentPropsResolver<P> };

export type ClientTestOptions<P extends object> = Partial<Pick<AppOptions, "root" | "error">> &
  TestDocumentOptions<P> & {
    /** 指定すると、createAppで作ったappをHonoのappのこのパスに載せる */
    basePath?: string;
  };

const createServerApp = <P extends object>(
  pages: PageLoaders<object>,
  root: string,
  { basePath, error, document, documentProps }: ClientTestOptions<P>,
) => {
  const app = document
    ? createApp(pages, { root, error, document, documentProps })
    : createApp(pages, { root, error, document: TestDocument });
  if (basePath === undefined) {
    return app;
  }
  const parent = new Hono();
  parent.route(basePath, app);
  parent.notFound(crossbuckNotFoundHandler(app));
  return parent;
};

const copyAttributes = (from: Element, to: Element) => {
  for (const name of to.getAttributeNames()) {
    to.removeAttribute(name);
  }
  for (const { name, value } of from.attributes) {
    to.setAttribute(name, value);
  }
};

/** documentの中身をparsedと同じにする。ブラウザの入口はテストがhydrate()を呼ぶので、読み込ませない */
export const replaceDocumentWith = (parsed: Document) => {
  for (const script of parsed.querySelectorAll("script[src]")) {
    script.remove();
  }
  copyAttributes(parsed.documentElement, document.documentElement);
  copyAttributes(parsed.body, document.body);
  document.head.innerHTML = parsed.head.innerHTML;
  document.body.innerHTML = parsed.body.innerHTML;
};

/** pagesから作ったappのfetchをサーバーの代わりにし、ブラウザと同じようにリダイレクトをたどるfetchを各テストに用意する */
export const createClientTest = <P extends object = Record<never, never>>(
  pages: PageLoaders<object>,
  options: ClientTestOptions<P> = {},
) => {
  const root = options.root ?? "/pages";
  const app = createServerApp(pages, root, options);
  const state: { requests: Request[]; listeners: RegisteredListener[] } = { requests: [], listeners: [] };

  const send = async (request: Request, redirectCount: number): Promise<Response> => {
    state.requests.push(request);
    const response = await app.fetch(request);
    const location = response.headers.get("Location");
    if (!location || !isRedirect(response) || redirectCount >= maxRedirects) {
      Object.defineProperty(response, "url", { value: request.url });
      return response;
    }
    const method = response.status === 303 ? "GET" : request.method;
    return send(new Request(new URL(location, request.url), { method, headers: request.headers }), redirectCount + 1);
  };

  const fetchLikeBrowser = (input: string | URL | Request, init?: RequestInit) =>
    send(new Request(new URL(toUrl(input), location.href), init), 0);

  beforeEach(() => {
    state.requests = [];
    state.listeners = [];
    vi.stubGlobal("fetch", fetchLikeBrowser);
    const addEventListener = window.addEventListener.bind(window);
    vi.spyOn(window, "addEventListener").mockImplementation((type, listener, options) => {
      if (listener) {
        state.listeners.push({ type, listener });
      }
      addEventListener(type, listener, options);
    });
  });

  afterEach(() => {
    unmountHydratedRoot();
    vi.restoreAllMocks();
    for (const { type, listener } of state.listeners) {
      window.removeEventListener(type, listener);
    }
    vi.unstubAllGlobals();
    replaceDocumentWith(new DOMParser().parseFromString("<html><head></head><body></body></html>", "text/html"));
    history.replaceState(null, "", "/");
  });

  const loadServerHtml = async (path: string): Promise<void> => {
    history.replaceState(null, "", path);
    const html = await (await app.fetch(new Request(location.href))).text();
    replaceDocumentWith(new DOMParser().parseFromString(html, "text/html"));
  };

  const open = async (path: string, clientPages: PageLoaders<object> = pages): Promise<void> => {
    await loadServerHtml(path);
    await (options.document
      ? hydrate(clientPages, { root, document: options.document, basePath: options.basePath })
      : hydrate(clientPages, { root, document: TestDocument, basePath: options.basePath }));
  };

  const navigationRequests = () =>
    state.requests
      .filter((request) => request.headers.has("X-Crossbuck-Navigation"))
      .map((request) => new URL(request.url).pathname);

  const requests = () => state.requests.map((request) => new URL(request.url).pathname);

  return { open, loadServerHtml, navigationRequests, requests };
};
