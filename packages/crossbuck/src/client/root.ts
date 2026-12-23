import { createElement, useSyncExternalStore } from "react";
import { NavigationErrorBoundary } from "./error-boundary.js";
import { viewStore } from "./view.js";
import type { DocumentComponent } from "../shared/document.js";
import { documentChildren } from "../shared/page-data.js";

export type RootProps = {
  document: DocumentComponent<object>;
  /** 最初のHTMLに埋め込まれていたページデータ。ハイドレートで同じものを描画する */
  initialPageDataText: string;
};

export const Root = ({ document: documentComponent, initialPageDataText }: RootProps) => {
  const view = useSyncExternalStore(viewStore.subscribe, viewStore.get, viewStore.get);
  if (!view) {
    return null;
  }
  const element = createElement(view.component, { key: view.pageInstanceKey, ...view.pageData.props });
  const content = view.layout ? createElement(view.layout, null, element) : element;
  const children = documentChildren(null, initialPageDataText, createElement(NavigationErrorBoundary, null, content));
  return createElement(documentComponent, { ...view.pageData.documentProps, children });
};
