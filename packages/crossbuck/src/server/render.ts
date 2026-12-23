import { createElement, type ComponentType, type ReactElement, type ReactNode } from "react";

export type Layout = ComponentType<{ children: ReactNode }>;

export type RenderOptions = {
  layout?: Layout;
  status?: number;
  headers?: HeadersInit;
};

export type RenderResult = {
  readonly kind: "render";
  readonly component: object;
  readonly element: ReactElement;
  readonly props: object;
  readonly options: RenderOptions;
};

export const render = <P extends object>(
  component: ComponentType<P>,
  props: P,
  options: RenderOptions = {},
): RenderResult => ({ kind: "render", component, element: createElement(component, props), props, options });
