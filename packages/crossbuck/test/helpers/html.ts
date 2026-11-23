import { Window } from "happy-dom";

export const parseHtml = (html: string) => new new Window().DOMParser().parseFromString(html, "text/html");

export type ParsedHtml = ReturnType<typeof parseHtml>;

export const moduleScriptSources = (document: ParsedHtml): string[] =>
  [...document.querySelectorAll('script[type="module"][src]')].map((script) => script.getAttribute("src") ?? "");

export const modulePreloadHrefs = (document: ParsedHtml): string[] =>
  [...document.querySelectorAll('link[rel="modulepreload"]')].map((link) => link.getAttribute("href") ?? "");

export const embeddedPageData = (document: ParsedHtml) =>
  JSON.parse(document.getElementById("__crossbuck")?.textContent ?? "null");
