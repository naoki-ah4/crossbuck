import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { type BlankEnv } from "hono/types";
import {
  type DocumentOptions,
  DocumentPropsError,
  documentPropsErrorResponse,
  createDocumentResolver,
} from "./document-props.js";
import { type ErrorPage, createErrorPageRenderer } from "./error-page.js";
import { isErrorStatus } from "./error.js";
import { findHandler, allowedMethods } from "./find-handler.js";
import { isErrorResult, toHandlerResult } from "./handler-result.js";
import { type NotFoundHandler, notFoundHandlerKey, type CrossbuckApp } from "./not-found.js";
import { respond } from "./respond.js";
import { requireDocument } from "../shared/document.js";
import type { PageLoaders } from "../shared/page-exports.js";
import { isRouteKey, createRoute, toRoutePaths, toParams, sortRoutes } from "../shared/routes.js";

export type AppOptions<P extends object = Record<never, never>> = {
  /** パスを持つページを置くディレクトリ。このディレクトリからの相対パスがページのパスになる */
  root: string;
  /** エラー画面のモジュールのキー */
  error?: string;
} & DocumentOptions<P>;

const withHeader = (response: Response, name: string, value: string): Response => {
  const copied = new Response(response.body, response);
  copied.headers.set(name, value);
  return copied;
};

const findErrorPage = <M>(
  loaders: ReadonlyMap<string, () => Promise<M>>,
  key: string | undefined,
): ErrorPage<M> | undefined => {
  if (key === undefined) {
    return undefined;
  }
  const load = loaders.get(key);
  if (!load) {
    throw new Error(`The error page ${key} is not included in the pages passed to createApp`);
  }
  return { key, load };
};

export const createApp = <M, P extends object = Record<never, never>>(
  pages: PageLoaders<M>,
  options: AppOptions<P>,
): CrossbuckApp => {
  requireDocument(options.document, "createApp");
  const loaders = new Map(Object.entries(pages));
  const documentFor = createDocumentResolver<P>(options);
  const renderErrorPage = createErrorPageRenderer(findErrorPage(loaders, options.error), documentFor);
  const routes = sortRoutes(
    [...loaders]
      .filter(([key]) => isRouteKey(key, options.root))
      .map(([key, load]) => createRoute(key, options.root, { key, load })),
  );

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
      return await respond(c, documentFor, { key: route.value.key, page }, result);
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
