import { createElement, Fragment, type ReactElement, type ReactNode } from "react";
import { preinit, preloadModule } from "react-dom";
import { renderToReadableStream } from "react-dom/server";
import { clientEntry } from "virtual:crossbuck/document";
import type { RenderResult } from "./render.js";
import { navigationHeader, documentChildren, type PageData } from "../shared/page-data.js";

export type DocumentToRender = {
  /** ページデータでブラウザに渡すprops */
  props: object;
  render: (children: ReactNode) => ReactElement;
};

const serializePageData = (pageData: PageData): string => JSON.stringify(pageData).replaceAll("<", "\\u003c");

/** 描画すると、ブラウザの入口と描画するページが読み込むCSSとモジュールを `<head>` に入れる */
const ClientAssets = ({ page }: { page: string }) => {
  for (const href of [...clientEntry.styles, ...(clientEntry.pageStyles[page] ?? [])]) {
    preinit(href, { as: "style", precedence: "default" });
  }
  for (const href of [...clientEntry.preloads, ...(clientEntry.pageModules[page] ?? [])]) {
    preloadModule(href);
  }
  return null;
};

const renderDocument = (document: DocumentToRender, children: ReactNode, bootstrapModules: string[]) =>
  renderToReadableStream(document.render(children), { bootstrapModules });

const htmlHeaders = (headers: HeadersInit | undefined): Headers => {
  const responseHeaders = new Headers(headers);
  if (!responseHeaders.has("Content-Type")) {
    responseHeaders.set("Content-Type", "text/html; charset=utf-8");
  }
  return responseHeaders;
};

export const renderToResponse = async (
  result: RenderResult,
  pageData: PageData,
  document: DocumentToRender,
): Promise<Response> => {
  const { layout, status = 200, headers } = result.options;
  const content = layout ? createElement(layout, null, result.element) : result.element;
  const children = documentChildren(
    createElement(ClientAssets, { page: pageData.page }),
    serializePageData(pageData),
    content,
  );
  const body = await renderDocument(document, children, clientEntry.modules);
  const responseHeaders = htmlHeaders(headers);
  responseHeaders.append("Vary", navigationHeader);
  return new Response(body, { status, headers: responseHeaders });
};

export const renderToNavigationResponse = (result: RenderResult, pageData: PageData): Response => {
  const { status = 200, headers } = result.options;
  const responseHeaders = new Headers(headers);
  responseHeaders.set(navigationHeader, "1");
  responseHeaders.append("Vary", navigationHeader);
  return Response.json(pageData, { status, headers: responseHeaders });
};

export type BuiltInErrorContent = {
  title: string;
  details: string | undefined;
};

export const renderBuiltInErrorDocument = async (
  status: number,
  { title, details }: BuiltInErrorContent,
  document: DocumentToRender,
): Promise<Response> => {
  const children = createElement(
    Fragment,
    null,
    createElement("title", null, title),
    createElement("h1", null, title),
    details === undefined ? null : createElement("pre", null, details),
  );
  return new Response(await renderDocument(document, children, []), { status, headers: htmlHeaders(undefined) });
};
