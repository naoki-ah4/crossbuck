import { createElement, Fragment, type ReactNode } from "react";
import { isObject } from "./guards.js";

export const pageDataElementId = "__crossbuck";

export const navigationHeader = "X-Crossbuck-Navigation";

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
