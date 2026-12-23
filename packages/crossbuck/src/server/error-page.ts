import { type Context, type Env } from "hono";
import { builtInErrorContent, plainErrorResponse } from "./built-in-error.js";
import { documentPropsErrorResponse, type DocumentResolver } from "./document-props.js";
import { type ErrorStatus } from "./error.js";
import { isErrorResult, toHandlerResult } from "./handler-result.js";
import type { ErrorHandler } from "./handler.js";
import { renderBuiltInErrorDocument } from "./html.js";
import { withContextHeaders, respond } from "./respond.js";
import { toError, functionOf } from "../shared/guards.js";
import { findExport } from "../shared/page-exports.js";

const builtInErrorResponse = async <E extends Env>(
  c: Context<E>,
  documentFor: DocumentResolver,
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

export type ErrorPage<M> = {
  key: string;
  load: () => Promise<M>;
};

type ErrorPageRenderer = <E extends Env>(
  c: Context<E>,
  status: ErrorStatus,
  cause: Error | undefined,
) => Promise<Response>;

export const createErrorPageRenderer =
  <M>(errorPage: ErrorPage<M> | undefined, documentFor: DocumentResolver): ErrorPageRenderer =>
  async <E extends Env>(c: Context<E>, status: ErrorStatus, cause: Error | undefined): Promise<Response> => {
    try {
      await documentFor(c);
    } catch (documentError) {
      return documentPropsErrorResponse(documentError);
    }
    if (!errorPage) {
      return builtInErrorResponse(c, documentFor, status, cause);
    }
    const request = c.req.raw;
    try {
      const page = await errorPage.load();
      const handler = findExport(page, "GET", functionOf<ErrorHandler<E>>());
      if (!handler) {
        throw new Error(`The error page ${errorPage.key} does not export GET`);
      }
      const result = await toHandlerResult(errorPage.key, handler({ request, params: {}, c, status, cause }));
      if (isErrorResult(result)) {
        return await builtInErrorResponse(c, documentFor, status, cause);
      }
      const resultWithStatus =
        result instanceof Response ? result : { ...result, options: { status, ...result.options } };
      return await respond(c, documentFor, { key: errorPage.key, page }, resultWithStatus);
    } catch (errorPageError) {
      console.error(errorPageError);
      return builtInErrorResponse(c, documentFor, 500, cause ?? toError(errorPageError));
    }
  };
