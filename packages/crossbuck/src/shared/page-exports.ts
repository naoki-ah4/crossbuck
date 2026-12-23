import { type ComponentType } from "react";
import { isObject, functionOf } from "./guards.js";

export type PageLoaders<M> = Record<string, () => Promise<M>>;

export const componentsExportName = "__crossbuckComponents";

export const includeExportName = "include";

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
