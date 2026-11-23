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

type Callable = ((...args: never[]) => unknown) | (abstract new (...args: never[]) => unknown);

/** 引数と戻り値の型は実行時に確かめられないので、関数であることだけを確かめる */
const isFunctionOf = <F extends Callable>(value: unknown): value is F => typeof value === "function";

export const toFunctionOf = <F extends Callable>(value: unknown): F | undefined =>
  isFunctionOf<F>(value) ? value : undefined;

const toComponent = toFunctionOf<ComponentType<object>>;

const toEntryMap = <V>(value: V): Map<string, unknown> =>
  new Map(Object.entries(typeof value === "object" && value !== null ? value : {}));

const toComponentMap = <V>(value: V) =>
  new Map([...toEntryMap(value)].map(([name, exported]) => [name, toComponent(exported)] as const));

const toComponentList = <V>(value: V) => (Array.isArray(value) ? value.map(toComponent) : []);

/** ページのモジュールのexportを取り出し、parseで期待する形に変える */
export const findExport = <M, T>(page: M, name: string, parse: (exported: unknown) => T): T =>
  parse(toEntryMap(page).get(name));

const findComponents = <M>(page: M) => findExport(page, componentsExportName, toComponentMap);

const findIncludedComponents = <M>(page: M) => findExport(page, includeExportName, toComponentList);

const includedComponentNamePattern = /^include\[(\d+)\]$/;

const findIncludedComponentName = <M>(page: M, component: object): string | undefined => {
  const index = findIncludedComponents(page).findIndex((included) => included === component);
  return index === -1 ? undefined : `include[${index}]`;
};

const findIncludedComponent = <M>(page: M, name: string) => {
  const index = includedComponentNamePattern.exec(name)?.[1];
  return index === undefined ? undefined : findIncludedComponents(page)[Number(index)];
};

/** ページデータに入れる名前。render()に名前で書いたものはその名前、includeに並べたものは `include[位置]` */
export const findComponentName = <M>(page: M, component: object): string | undefined =>
  [...findComponents(page)].find(([, value]) => value === component)?.[0] ?? findIncludedComponentName(page, component);

export const findComponent = <M>(page: M, name: string): ComponentType<object> | undefined =>
  findComponents(page).get(name) ?? findIncludedComponent(page, name);
