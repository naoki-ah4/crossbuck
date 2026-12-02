import { createElement } from "react";
import { renderToReadableStream } from "react-dom/server.edge";
import { clientEntryTags } from "virtual:crossbuck/document";
import { navigationHeader, pageDataElementId, rootElementId, type PageData } from "./page-module.js";
import type { RenderResult } from "./render.js";

const serializePageData = (pageData: PageData): string => JSON.stringify(pageData).replaceAll("<", "\\u003c");

const documentHead = (pageData: PageData): string =>
  `<!doctype html><html><head><meta charset="utf-8">${clientEntryTags}</head><body>` +
  `<script type="application/json" id="${pageDataElementId}">${serializePageData(pageData)}</script>` +
  `<div id="${rootElementId}">`;

const documentTail = "</div></body></html>";

const wrapStream = (head: string, body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> => {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start: async (controller) => {
      controller.enqueue(encoder.encode(head));
      for await (const chunk of body) {
        controller.enqueue(chunk);
      }
      controller.enqueue(encoder.encode(documentTail));
      controller.close();
    },
  });
};

export const renderToResponse = async (result: RenderResult, pageData: PageData): Promise<Response> => {
  const { layout, status = 200, headers } = result.options;
  const element = layout ? createElement(layout, null, result.element) : result.element;
  const body = await renderToReadableStream(element);
  const responseHeaders = new Headers(headers);
  if (!responseHeaders.has("Content-Type")) {
    responseHeaders.set("Content-Type", "text/html; charset=utf-8");
  }
  responseHeaders.append("Vary", navigationHeader);
  return new Response(wrapStream(documentHead(pageData), body), { status, headers: responseHeaders });
};

export const renderToNavigationResponse = (result: RenderResult, pageData: PageData): Response => {
  const { status = 200, headers } = result.options;
  const responseHeaders = new Headers(headers);
  responseHeaders.set(navigationHeader, "1");
  responseHeaders.append("Vary", navigationHeader);
  return Response.json(pageData, { status, headers: responseHeaders });
};
