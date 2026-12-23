import { createElement, type ComponentProps, type MouseEvent } from "react";
import { navigate } from "./navigate.js";

const isPlainLeftClick = (event: MouseEvent<HTMLAnchorElement>): boolean =>
  !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const isSameDocumentHashLink = (url: URL): boolean =>
  url.hash !== "" && url.pathname === location.pathname && url.search === location.search;

const shouldNavigate = (event: MouseEvent<HTMLAnchorElement>, props: ComponentProps<"a">): boolean => {
  if (!isPlainLeftClick(event) || (props.target && props.target !== "_self") || props.download !== undefined) {
    return false;
  }
  const url = new URL(event.currentTarget.href);
  return url.origin === location.origin && !isSameDocumentHashLink(url);
};

export type LinkProps = ComponentProps<"a"> & {
  href: string;
};

export const Link = ({ onClick, ...props }: LinkProps) =>
  createElement("a", {
    ...props,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (shouldNavigate(event, props)) {
        event.preventDefault();
        void navigate(event.currentTarget.href);
      }
    },
  });
