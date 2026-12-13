import { Window } from "happy-dom";
import * as v from "valibot";
import { pageDataSchema } from "./page-data.js";

export const parseHtml = (html: string) => new new Window().DOMParser().parseFromString(html, "text/html");

export type ParsedHtml = ReturnType<typeof parseHtml>;

export const moduleScriptSources = (document: ParsedHtml): string[] =>
  [...document.querySelectorAll('script[type="module"][src]')].map((script) => script.getAttribute("src") ?? "");

export const modulePreloadHrefs = (document: ParsedHtml): string[] =>
  [...document.querySelectorAll('link[rel="modulepreload"]')].map((link) => link.getAttribute("href") ?? "");

export const embeddedPageData = (document: ParsedHtml) =>
  v.parse(pageDataSchema, JSON.parse(document.getElementById("__crossbuck")?.textContent ?? "null"));

export const headStylesheetHrefs = (document: ParsedHtml): string[] =>
  [...document.querySelectorAll('head > link[rel="stylesheet"]')].map((link) => link.getAttribute("href") ?? "");
