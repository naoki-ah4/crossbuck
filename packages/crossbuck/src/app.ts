import { createElement } from "react";
import { Hono, type Context, type Env } from "hono";
import { HTTPException } from "hono/http-exception";
import type { BlankEnv } from "hono/types";
import { requireDocument, type DocumentComponent } from "./document.js";
import { builtInErrorContent, isErrorStatus, plainErrorResponse, toError, type ErrorStatus } from "./error-page.js";
import {
  renderBuiltInErrorDocument,
  renderToNavigationResponse,
  renderToResponse,
  type DocumentToRender,
} from "./html.js";
import {
  allMethodsHandlerName,
  findComponentName,
  findExport,
  functionOf,
  httpMethods,
  isHttpMethod,
  isObject,
  navigationHeader,
  type PageData,
} from "./page-module.js";
import { isHelperResponse, type ErrorResult, type RenderResult } from "./render.js";
import { createRoute, isRouteKey, sortRoutes, toParams, toRoutePaths } from "./routes.js";

export type HandlerContext<E extends Env = BlankEnv> = {
  request: Request;
  params: Record<string, string>;
  /** HonoのContext */
  c: Context<E>;
};

export type ErrorHandlerContext<E extends Env = BlankEnv> = HandlerContext<E> & {
  status: ErrorStatus;
  /** ハンドラや描画で起きた例外。それ以外はundefined */
  cause: Error | undefined;
};

export type HandlerResult = RenderResult | Response | ErrorResult;

export type Handler<E extends Env = BlankEnv> = (context: HandlerContext<E>) => HandlerResult | Promise<HandlerResult>;

export type ErrorHandler<E extends Env = BlankEnv> = (
  context: ErrorHandlerContext<E>,
) => HandlerResult | Promise<HandlerResult>;

export type PageLoaders<M> = Record<string, () => Promise<M>>;

export type DocumentPropsContext = {
  request: Request;
  /** HonoのContext */
  c: Context;
};

export type DocumentPropsResolver<P extends object> = (context: DocumentPropsContext) => P | Promise<P>;

type DocumentOptions<P extends object> =
  | {
      /** `<html>`、`<head>`、`<body>` を描画するコンポーネント */
      document: DocumentComponent;
      documentProps?: undefined;
    }
  | {
      /** `<html>`、`<head>`、`<body>` を描画するコンポーネント */
      document: DocumentComponent<P>;
      /** リクエストごとに、Documentに渡すpropsを決める */
      documentProps: DocumentPropsResolver<P>;
    };

export type AppOptions<P extends object = Record<never, never>> = {
  /** パスを持つページを置くディレクトリ。このディレクトリからの相対パスがページのパスになる */
  root: string;
  /** エラー画面のモジュールのキー */
  error?: string;
} & DocumentOptions<P>;

/** どのEnvのHonoのappのnotFoundにも渡せる */
export type NotFoundHandler = <E extends Env>(c: Context<E>) => Promise<Response>;

export const notFoundHandlerKey = Symbol("crossbuck.notFoundHandler");

export type CrossbuckApp = Hono & {
  readonly [notFoundHandlerKey]: NotFoundHandler;
};

const findExportedHandler = <M>(page: M, name: string) => findExport(page, name, functionOf<Handler>());

const findMethodHandler = <M>(page: M, method: string): Handler | undefined =>
  isHttpMethod(method) ? findExportedHandler(page, method) : undefined;

const findHandler = <M>(page: M, method: string): Handler | undefined =>
  findMethodHandler(page, method) ??
  (method === "HEAD" ? findMethodHandler(page, "GET") : undefined) ??
  findExportedHandler(page, allMethodsHandlerName);

const allowedMethods = <M>(page: M): string =>
  httpMethods.filter((method) => method === "OPTIONS" || findHandler(page, method) !== undefined).join(", ");

const isErrorResult = (result: HandlerResult): result is ErrorResult =>
  !(result instanceof Response) && result.kind === "error";

const isHandlerResult = <V>(value: V): value is V & HandlerResult =>
  value instanceof Response ||
  (typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    (value.kind === "render" || (value.kind === "error" && "status" in value && typeof value.status === "number")));

const toHandlerResult = async <R>(key: string, returned: R): Promise<HandlerResult> => {
  const result = await returned;
  if (!isHandlerResult(result)) {
    throw new Error(`The handler in ${key} must return render(), a Response, or error()`);
  }
  return result;
};

const withHeader = (response: Response, name: string, value: string): Response => {
  const copied = new Response(response.body, response);
  copied.headers.set(name, value);
  return copied;
};

/** `c.header()` や `setCookie()` で設定したヘッダーを入れて作り直す。`Vary` は上書きせずに足す */
const withContextHeaders = <E extends Env>(c: Context<E>, response: Response): Response => {
  const withoutVary = new Response(response.body, response);
  const vary = withoutVary.headers.get("Vary");
  withoutVary.headers.delete("Vary");
  const merged = c.newResponse(withoutVary.body, withoutVary);
  if (vary !== null) {
    merged.headers.append("Vary", vary);
  }
  return merged;
};

const toPageData = <M>(key: string, page: M, result: RenderResult, documentProps: object): PageData => {
  if (typeof result.component !== "function") {
    throw new Error(
      `The component passed to render() in ${key} is not a function. Pass a function or class component.`,
    );
  }
  if (result.options.layout && typeof result.options.layout !== "function") {
    throw new Error(`The layout passed to render() in ${key} is not a function. Pass a function or class component.`);
  }
  const component = findComponentName(page, result.component);
  if (!component) {
    throw new Error(
      `Cannot identify the component passed to render() in ${key}. Pass a component by name, e.g. render(Page, props), or list it in the include export, e.g. export const include = [Page].`,
    );
  }
  const layout = result.options.layout ? findComponentName(page, result.options.layout) : undefined;
  if (result.options.layout && !layout) {
    throw new Error(
      `Cannot identify the layout passed to render() in ${key}. Pass a layout by name in an object literal, e.g. { layout: MainLayout }, or list it in the include export, e.g. export const include = [MainLayout].`,
    );
  }
  return { page: key, component, layout, props: result.props, documentProps };
};

class DocumentPropsError extends Error {}

const documentPropsErrorResponse = <T>(thrown: T): Response => {
  const cause = toError(thrown instanceof DocumentPropsError ? thrown.cause : thrown);
  console.error(cause);
  return plainErrorResponse(500, cause);
};

export const createApp = <M, P extends object = Record<never, never>>(
  pages: PageLoaders<M>,
  options: AppOptions<P>,
): CrossbuckApp => {
  requireDocument(options.document, "createApp");

  const resolveDocument = async <E extends Env>(c: Context<E>): Promise<DocumentToRender> => {
    if (options.documentProps === undefined) {
      const { document } = options;
      return { props: {}, render: (children) => createElement(document, { children }) };
    }
    const { document } = options;
    const props: P = await options.documentProps({ request: c.req.raw, c });
    if (!isObject(props)) {
      throw new Error("documentProps passed to createApp() must return an object");
    }
    return { props, render: (children) => createElement(document, { ...props, children }) };
  };

  const resolvedDocuments = new WeakMap<Request, Promise<DocumentToRender>>();

  /** 1リクエストで1回だけdocumentPropsを呼ぶ。失敗はDocumentPropsErrorにする */
  const documentFor = <E extends Env>(c: Context<E>): Promise<DocumentToRender> => {
    const resolved = resolvedDocuments.get(c.req.raw);
    if (resolved) {
      return resolved;
    }
    const resolving = resolveDocument(c).catch(<T>(thrown: T) => {
      throw new DocumentPropsError("documentProps failed", { cause: thrown });
    });
    resolvedDocuments.set(c.req.raw, resolving);
    return resolving;
  };

  const respond = async <M, E extends Env>(
    c: Context<E>,
    key: string,
    page: M,
    result: RenderResult | Response,
  ): Promise<Response> => {
    if (result instanceof Response) {
      return isHelperResponse(result) ? withContextHeaders(c, result) : result;
    }
    const document = await documentFor(c);
    const pageData = toPageData(key, page, result, document.props);
    const response = c.req.raw.headers.has(navigationHeader)
      ? renderToNavigationResponse(result, pageData)
      : await renderToResponse(result, pageData, document);
    return withContextHeaders(c, response);
  };

  const builtInErrorResponse = async <E extends Env>(
    c: Context<E>,
    status: ErrorStatus,
    cause: Error | undefined,
  ): Promise<Response> => {
    try {
      const document = await documentFor(c);
      return withContextHeaders(
        c,
        await renderBuiltInErrorDocument(status, builtInErrorContent(status, cause), document),
      );
    } catch (documentError) {
      console.error(documentError);
      return plainErrorResponse(500, cause ?? toError(documentError));
    }
  };

  const loaders = new Map(Object.entries(pages));
  const errorPageKey = options.error;
  if (errorPageKey !== undefined && !loaders.has(errorPageKey)) {
    throw new Error(`The error page ${errorPageKey} is not included in the pages passed to createApp`);
  }
  const routes = sortRoutes(
    [...loaders]
      .filter(([key]) => isRouteKey(key, options.root))
      .map(([key, load]) => createRoute(key, options.root, { key, load })),
  );

  const renderErrorPage = async <E extends Env>(
    c: Context<E>,
    status: ErrorStatus,
    cause: Error | undefined,
  ): Promise<Response> => {
    try {
      await documentFor(c);
    } catch (documentError) {
      return documentPropsErrorResponse(documentError);
    }
    const load = errorPageKey === undefined ? undefined : loaders.get(errorPageKey);
    if (errorPageKey === undefined || !load) {
      return builtInErrorResponse(c, status, cause);
    }
    const request = c.req.raw;
    try {
      const page = await load();
      const handler = findExport(page, "GET", functionOf<ErrorHandler<E>>());
      if (!handler) {
        throw new Error(`The error page ${errorPageKey} does not export GET`);
      }
      const result = await toHandlerResult(errorPageKey, handler({ request, params: {}, c, status, cause }));
      if (isErrorResult(result)) {
        return await builtInErrorResponse(c, status, cause);
      }
      const resultWithStatus =
        result instanceof Response ? result : { ...result, options: { status, ...result.options } };
      return await respond(c, errorPageKey, page, resultWithStatus);
    } catch (errorPageError) {
      console.error(errorPageError);
      return builtInErrorResponse(c, 500, cause ?? toError(errorPageError));
    }
  };

  const app = new Hono();

  for (const route of routes) {
    const handlePage = async (c: Context<BlankEnv>): Promise<Response> => {
      const request = c.req.raw;
      const page = await route.value.load();
      const handler = findHandler(page, request.method);
      if (!handler) {
        return request.method === "OPTIONS"
          ? new Response(null, { status: 204, headers: { Allow: allowedMethods(page) } })
          : withHeader(await renderErrorPage(c, 405, undefined), "Allow", allowedMethods(page));
      }
      const params = toParams(route, c.req.param(), c.req.path);
      const result = await toHandlerResult(route.value.key, handler({ request, params, c }));
      if (isErrorResult(result)) {
        return renderErrorPage(c, result.status, undefined);
      }
      return await respond(c, route.value.key, page, result);
    };
    for (const path of toRoutePaths(route)) {
      app.all(path, handlePage);
    }
  }

  const handleNotFound: NotFoundHandler = (c) => renderErrorPage(c, 404, undefined);
  app.notFound(handleNotFound);
  app.onError((thrown, c) => {
    if (thrown instanceof HTTPException) {
      return thrown.res || !isErrorStatus(thrown.status)
        ? thrown.getResponse()
        : renderErrorPage(c, thrown.status, undefined);
    }
    if (thrown instanceof DocumentPropsError) {
      return documentPropsErrorResponse(thrown);
    }
    console.error(thrown);
    return renderErrorPage(c, 500, thrown);
  });
  return Object.assign(app, { [notFoundHandlerKey]: handleNotFound });
};

/** createAppで作ったappのエラー画面を404で表示する。Honoのappに載せたとき、親の `notFound` に渡す */
export const crossbuckNotFoundHandler = (app: CrossbuckApp): NotFoundHandler => app[notFoundHandlerKey];
