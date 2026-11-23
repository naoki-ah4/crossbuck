import { afterEach, beforeEach, vi } from "vitest";
import { hydrate } from "crossbuck/client";
import { Hono } from "hono";
import { createApp, crossbuckNotFoundHandler, type AppOptions, type PageLoaders } from "crossbuck";

type RegisteredListener = {
  type: string;
  listener: EventListenerOrEventListenerObject;
};

const maxRedirects = 20;

const isRedirect = (response: Response): boolean =>
  response.status >= 300 && response.status < 400 && response.headers.has("Location");

const toUrl = (input: string | URL | Request): string => (input instanceof Request ? input.url : String(input));

export type ClientTestOptions = Partial<AppOptions> & {
  /** 指定すると、createAppで作ったappをHonoのappのこのパスに載せる */
  basePath?: string;
};

const createServerApp = (pages: PageLoaders<object>, { basePath, ...options }: ClientTestOptions & AppOptions) => {
  const app = createApp(pages, options);
  if (basePath === undefined) {
    return app;
  }
  const parent = new Hono();
  parent.route(basePath, app);
  parent.notFound(crossbuckNotFoundHandler(app));
  return parent;
};

/** pagesから作ったappのfetchをサーバーの代わりにし、ブラウザと同じようにリダイレクトをたどるfetchを各テストに用意する */
export const createClientTest = (pages: PageLoaders<object>, options: ClientTestOptions = {}) => {
  const root = options.root ?? "/pages";
  const app = createServerApp(pages, { ...options, root });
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
    vi.restoreAllMocks();
    for (const { type, listener } of state.listeners) {
      window.removeEventListener(type, listener);
    }
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
    history.replaceState(null, "", "/");
  });

  const loadServerHtml = async (path: string): Promise<void> => {
    history.replaceState(null, "", path);
    const html = await (await app.fetch(new Request(location.href))).text();
    document.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
  };

  const open = async (path: string, clientPages: PageLoaders<object> = pages): Promise<void> => {
    await loadServerHtml(path);
    await hydrate(clientPages, { root, basePath: options.basePath });
  };

  const navigationRequests = () =>
    state.requests
      .filter((request) => request.headers.has("X-Crossbuck-Navigation"))
      .map((request) => new URL(request.url).pathname);

  const requests = () => state.requests.map((request) => new URL(request.url).pathname);

  return { open, loadServerHtml, navigationRequests, requests };
};
