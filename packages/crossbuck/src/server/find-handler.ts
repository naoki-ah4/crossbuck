import type { Handler } from "./handler.js";
import { functionOf } from "../shared/guards.js";
import { httpMethods, allMethodsHandlerName, isHttpMethod } from "../shared/http-methods.js";
import { findExport } from "../shared/page-exports.js";

const findExportedHandler = <M>(page: M, name: string) => findExport(page, name, functionOf<Handler>());

const findMethodHandler = <M>(page: M, method: string): Handler | undefined =>
  isHttpMethod(method) ? findExportedHandler(page, method) : undefined;

export const findHandler = <M>(page: M, method: string): Handler | undefined =>
  findMethodHandler(page, method) ??
  (method === "HEAD" ? findMethodHandler(page, "GET") : undefined) ??
  findExportedHandler(page, allMethodsHandlerName);

export const allowedMethods = <M>(page: M): string =>
  httpMethods.filter((method) => method === "OPTIONS" || findHandler(page, method) !== undefined).join(", ");
