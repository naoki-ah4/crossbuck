import { type ComponentType } from "react";
import type { PageData } from "../shared/page-data.js";
import { findComponent } from "../shared/page-exports.js";

export type View = {
  pageData: PageData;
  component: ComponentType<object>;
  layout: ComponentType<object> | undefined;
  pageInstanceKey: string;
};

const createViewStore = () => {
  const state: { view: View | undefined; listeners: Set<() => void> } = { view: undefined, listeners: new Set() };
  return {
    get: () => state.view,
    set: (view: View) => {
      state.view = view;
      for (const listener of state.listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      state.listeners.add(listener);
      return () => state.listeners.delete(listener);
    },
  };
};

export const viewStore = createViewStore();

export const toPageInstanceKey = (url: string): string => {
  const { pathname, search } = new URL(url, location.href);
  return pathname + search;
};

export const loadViewFrom = async <M>(
  pages: ReadonlyMap<string, () => Promise<M>>,
  pageData: PageData,
  url: string,
): Promise<View> => {
  const load = pages.get(pageData.page);
  if (!load) {
    throw new Error(`${pageData.page} is not included in the pages passed to hydrate()`);
  }
  const page = await load();
  const component = findComponent(page, pageData.component);
  if (!component) {
    throw new Error(`Component ${pageData.component} was not found in ${pageData.page}`);
  }
  const layout = pageData.layout ? findComponent(page, pageData.layout) : undefined;
  if (pageData.layout && !layout) {
    throw new Error(`Layout ${pageData.layout} was not found in ${pageData.page}`);
  }
  return { pageData, component, layout, pageInstanceKey: toPageInstanceKey(url) };
};
