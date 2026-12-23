import { type ComponentType, type ReactNode } from "react";
import { functionOf } from "./guards.js";

export type DocumentProps = {
  /** ページとレイアウト */
  children: ReactNode;
};

/** `<html>`、`<head>`、`<body>` を描画するコンポーネント */
export type DocumentComponent<P extends object = Record<never, never>> = ComponentType<P & DocumentProps>;

const toDocumentComponent = functionOf<DocumentComponent<object>>();

/** 渡されたDocumentを、ページデータのpropsを渡せるコンポーネントとして返す。関数でなければ例外を投げる */
export const requireDocument = <D>(document: D, caller: "createApp" | "hydrate"): DocumentComponent<object> => {
  const component = toDocumentComponent(document);
  if (!component) {
    throw new Error(
      `Pass the Document component to ${caller}(), e.g. ${caller}(pages, { root, document: Document }). Document renders <html>, <head>, and <body>.`,
    );
  }
  return component;
};
