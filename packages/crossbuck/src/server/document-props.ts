import { createElement } from "react";
import { type Context, type Env } from "hono";
import { plainErrorResponse } from "./built-in-error.js";
import type { DocumentToRender } from "./html.js";
import type { DocumentComponent } from "../shared/document.js";
import { toError, isObject } from "../shared/guards.js";

export type DocumentPropsContext = {
  request: Request;
  /** HonoのContext */
  c: Context;
};

export type DocumentPropsResolver<P extends object> = (context: DocumentPropsContext) => P | Promise<P>;

export type DocumentOptions<P extends object> =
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

export class DocumentPropsError extends Error {}

export const documentPropsErrorResponse = <T>(thrown: T): Response => {
  const cause = toError(thrown instanceof DocumentPropsError ? thrown.cause : thrown);
  console.error(cause);
  return plainErrorResponse(500, cause);
};

export type DocumentResolver = <E extends Env>(c: Context<E>) => Promise<DocumentToRender>;

const resolveDocument = async <P extends object, E extends Env>(
  options: DocumentOptions<P>,
  c: Context<E>,
): Promise<DocumentToRender> => {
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

/** 1リクエストで1回だけdocumentPropsを呼ぶ。失敗はDocumentPropsErrorにする */
export const createDocumentResolver = <P extends object>(options: DocumentOptions<P>): DocumentResolver => {
  const resolvedDocuments = new WeakMap<Request, Promise<DocumentToRender>>();
  return (c) => {
    const resolved = resolvedDocuments.get(c.req.raw);
    if (resolved) {
      return resolved;
    }
    const resolving = resolveDocument(options, c).catch(<T>(thrown: T) => {
      throw new DocumentPropsError("documentProps failed", { cause: thrown });
    });
    resolvedDocuments.set(c.req.raw, resolving);
    return resolving;
  };
};
