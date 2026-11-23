import type { ComponentType } from "react";

export const httpMethods = ["GET", "HEAD", "QUERY", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

export type HttpMethod = (typeof httpMethods)[number];

export const allMethodsHandlerName = "ALL";

export const isHandlerExportName = (name: string): boolean =>
  name === allMethodsHandlerName || httpMethods.some((httpMethod) => httpMethod === name);

export const componentsExportName = "__crossbuckComponents";

export const includeExportName = "include";

export const pageDataElementId = "__crossbuck";

export const rootElementId = "root";

export const navigationHeader = "X-Crossbuck-Navigation";

export type PageData = {
  page: string;
  component: string;
  layout: string | undefined;
  props: object;
};

export const parsePageData = <T>(data: T): PageData | undefined => {
  if (typeof data !== "object" || data === null) {
    return undefined;
  }
  if (!("page" in data) || !("component" in data) || !("props" in data)) {
    return undefined;
  }
  const { page, component, props } = data;
  if (typeof page !== "string" || typeof component !== "string" || typeof props !== "object" || props === null) {
    return undefined;
  }
  const layout = "layout" in data && typeof data.layout === "string" ? data.layout : undefined;
  return { page, component, layout, props };
};

export const isHttpMethod = (method: string): method is HttpMethod =>
  httpMethods.some((httpMethod) => httpMethod === method);

const toEntryMap = (value: unknown): Map<string, unknown> =>
  typeof value === "object" && value !== null
    ? new Map<string, unknown>(Object.entries(value))
    : new Map<string, unknown>();

export const findExport = <M>(page: M, name: string): unknown => toEntryMap(page).get(name);

const findComponents = <M>(page: M): Map<string, unknown> => toEntryMap(findExport(page, componentsExportName));

const findIncludedComponents = <M>(page: M): readonly unknown[] => {
  const included: unknown = findExport(page, includeExportName);
  return Array.isArray(included) ? included : [];
};

const includedComponentNamePattern = /^include\[(\d+)\]$/;

const findIncludedComponentName = <M>(page: M, component: object): string | undefined => {
  const index = findIncludedComponents(page).indexOf(component);
  return index === -1 ? undefined : `include[${index}]`;
};

const findIncludedComponent = <M>(page: M, name: string): unknown => {
  const index = includedComponentNamePattern.exec(name)?.[1];
  return index === undefined ? undefined : findIncludedComponents(page)[Number(index)];
};

/** ページデータに入れる名前。render()に名前で書いたものはその名前、includeに並べたものは `include[位置]` */
export const findComponentName = <M>(page: M, component: object): string | undefined =>
  [...findComponents(page)].find(([, value]) => value === component)?.[0] ?? findIncludedComponentName(page, component);

/** 引数と戻り値の型は実行時に確かめられないので、関数であることだけを確かめる */
export const isFunctionOf = <F extends ((...args: never[]) => unknown) | (abstract new (...args: never[]) => unknown)>(
  value: unknown,
): value is F => typeof value === "function";

export const findComponent = <M>(page: M, name: string): ComponentType<object> | undefined => {
  const component = findComponents(page).get(name) ?? findIncludedComponent(page, name);
  return isFunctionOf<ComponentType<object>>(component) ? component : undefined;
};
