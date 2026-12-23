import { TrieRouter } from "hono/router/trie-router";
import { isRouteKey, createRoute, toRoutePaths, sortRoutes } from "../shared/routes.js";

const withBasePath = (basePath: string, path: string): string => {
  const base = basePath.replace(/\/$/, "");
  return path === "/" ? base || "/" : `${base}${path}`;
};

/** Honoと同じく、%25をデコードせずにパスをデコードする */
const decodePathname = (pathname: string): string => {
  try {
    return decodeURI(pathname.replaceAll("%25", "%2525"));
  } catch {
    return pathname;
  }
};

export const createRouteMatcher = (keys: readonly string[], root: string, basePath: string) => {
  const router = new TrieRouter<string>();
  const routes = sortRoutes(keys.filter((key) => isRouteKey(key, root)).map((key) => createRoute(key, root, key)));
  for (const route of routes) {
    for (const path of toRoutePaths(route)) {
      router.add("ALL", withBasePath(basePath, path), route.value);
    }
  }
  return (pathname: string): boolean => router.match("GET", decodePathname(pathname))[0].length > 0;
};
