import { rememberScrollPosition } from "./history.js";

export const isSameDocumentHashLink = (url: URL): boolean =>
  url.href.includes("#") &&
  url.origin === location.origin &&
  url.pathname === location.pathname &&
  url.search === location.search;

/** ブラウザがハッシュへ移動すると元の位置が分からなくなるので、クリックした時点で覚える */
export const rememberScrollBeforeHashLink = ({ target }: MouseEvent) => {
  const anchor = target instanceof Element ? target.closest("a") : null;
  if (anchor && anchor.href !== "" && isSameDocumentHashLink(new URL(anchor.href))) {
    rememberScrollPosition();
  }
};
