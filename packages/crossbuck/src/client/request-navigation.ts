import { runtime } from "./runtime.js";
import type { View } from "./view.js";
import { navigationHeader, parsePageData } from "../shared/page-data.js";

type NavigationResult =
  | { kind: "page"; view: View; url: string }
  | { kind: "document"; html: string; url: string }
  | { kind: "reload" }
  | { kind: "failed" };

/** fetchの応答のURLにはハッシュが付かないので、リダイレクト先にハッシュがなければ、遷移を始めたURLのハッシュを付ける */
const withRequestedHash = (responseUrl: string, requestedUrl: string): string => {
  const finalUrl = new URL(responseUrl, location.href);
  if (finalUrl.hash === "") {
    finalUrl.hash = new URL(requestedUrl, location.href).hash;
  }
  return finalUrl.href;
};

export const requestNavigation = async (url: string): Promise<NavigationResult> => {
  if (!runtime.hasPage(new URL(url, location.href).pathname)) {
    return { kind: "reload" };
  }
  const response = await fetch(url, { headers: { [navigationHeader]: "1" } });
  if (response.headers.has(navigationHeader)) {
    const pageData = parsePageData(await response.json());
    const view = pageData ? await runtime.loadView?.(pageData, response.url) : undefined;
    return view ? { kind: "page", view, url: withRequestedHash(response.url, url) } : { kind: "reload" };
  }
  if (response.headers.get("Content-Type")?.startsWith("text/html")) {
    return { kind: "document", html: await response.text(), url: withRequestedHash(response.url, url) };
  }
  return { kind: "reload" };
};

export const failedNavigation: NavigationResult = { kind: "failed" };
