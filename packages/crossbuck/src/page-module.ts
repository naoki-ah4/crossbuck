import { createElement, Fragment, type ComponentType, type ReactNode } from "react";

export const httpMethods = ["GET", "HEAD", "QUERY", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

export type HttpMethod = (typeof httpMethods)[number];

export const allMethodsHandlerName = "ALL";

export const isHttpMethod = (method: string): method is HttpMethod =>
  httpMethods.some((httpMethod) => httpMethod === method);

export const isHandlerExportName = (name: string): boolean => name === allMethodsHandlerName || isHttpMethod(name);

export const componentsExportName = "__crossbuckComponents";

export const includeExportName = "include";

/** devでブラウザのコードが差し替わったあとに、windowで起きるイベント */
export const hotUpdateEventName = "crossbuck:hot-update";

export const pageDataElementId = "__crossbuck";

export const navigationHeader = "X-Crossbuck-Navigation";

/** ブラウザの入口が読み込むファイルのURL */
export type ClientEntry = {
  modules: string[];
  preloads: string[];
  styles: string[];
  /** ページのキーごとの、ページのモジュールが読み込むCSSのURL */
  pageStyles: Record<string, string[]>;
};

/** Documentの `children`。`useId` がずれないよう、サーバーとブラウザで同じ形にする */
export const documentChildren = (assets: ReactNode, serializedPageData: string, content: ReactNode) =>
  createElement(
    Fragment,
    null,
    assets,
    createElement("script", {
      type: "application/json",
      id: pageDataElementId,
      dangerouslySetInnerHTML: { __html: serializedPageData },
    }),
    content,
  );

export type PageData = {
  page: string;
  component: string;
  layout: string | undefined;
  props: object;
  /** Documentに渡すprops */
  documentProps: object;
};

export const isObject = <T>(value: T): value is T & object => typeof value === "object" && value !== null;

export const parsePageData = <T>(data: T): PageData | undefined => {
  if (!isObject(data)) {
    return undefined;
  }
  if (!("page" in data) || !("component" in data) || !("props" in data) || !("documentProps" in data)) {
    return undefined;
  }
  const { page, component, props, documentProps } = data;
  if (typeof page !== "string" || typeof component !== "string" || !isObject(props) || !isObject(documentProps)) {
    return undefined;
  }
  const layout = "layout" in data && typeof data.layout === "string" ? data.layout : undefined;
  return { page, component, layout, props, documentProps };
};

type Callable = ((...args: never[]) => void) | (abstract new (...args: never[]) => object);

/** 引数と戻り値の型は実行時に確かめられないので、関数であることだけを確かめる */
const isFunctionOf = <F, V>(value: V): value is V & F => typeof value === "function";

export const functionOf =
  <F extends Callable>() =>
  <V>(value: V): F | undefined =>
    isFunctionOf<F, V>(value) ? value : undefined;

const toComponent = functionOf<ComponentType<object>>();

const toComponentMap = <V>(value: V) =>
  new Map(
    Object.entries(isObject(value) ? value : {}).map(([name, exported]) => [name, toComponent(exported)] as const),
  );

const toComponentList = <V>(value: V) => (Array.isArray(value) ? value.map(toComponent) : []);

/** ページのモジュールのexportを取り出し、parseで期待する形に変える */
export const findExport = <M, T>(page: M, name: string, parse: <V>(exported: V) => T): T =>
  parse(isObject(page) && Object.hasOwn(page, name) ? Reflect.get(page, name) : undefined);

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
