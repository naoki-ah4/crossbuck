import { type Context, type Env } from "hono";
import type { DocumentResolver } from "./document-props.js";
import { renderToResponse, renderToNavigationResponse } from "./html.js";
import { isHelperResponse } from "./redirect.js";
import { type RenderResult } from "./render.js";
import { navigationHeader, type PageData } from "../shared/page-data.js";
import { findComponentName } from "../shared/page-exports.js";

/** `c.header()` や `setCookie()` で設定したヘッダーを入れて作り直す。`Vary` は上書きせずに足す */
export const withContextHeaders = <E extends Env>(c: Context<E>, response: Response): Response => {
  const withoutVary = new Response(response.body, response);
  const vary = withoutVary.headers.get("Vary");
  withoutVary.headers.delete("Vary");
  const merged = c.newResponse(withoutVary.body, withoutVary);
  if (vary !== null) {
    merged.headers.append("Vary", vary);
  }
  return merged;
};

const toPageData = <M>(key: string, page: M, result: RenderResult, documentProps: object): PageData => {
  if (typeof result.component !== "function") {
    throw new Error(
      `The component passed to render() in ${key} is not a function. Pass a function or class component.`,
    );
  }
  if (result.options.layout && typeof result.options.layout !== "function") {
    throw new Error(`The layout passed to render() in ${key} is not a function. Pass a function or class component.`);
  }
  const component = findComponentName(page, result.component);
  if (!component) {
    throw new Error(
      `Cannot identify the component passed to render() in ${key}. Pass a component by name, e.g. render(Page, props), or list it in the include export, e.g. export const include = [Page].`,
    );
  }
  const layout = result.options.layout ? findComponentName(page, result.options.layout) : undefined;
  if (result.options.layout && !layout) {
    throw new Error(
      `Cannot identify the layout passed to render() in ${key}. Pass a layout by name in an object literal, e.g. { layout: MainLayout }, or list it in the include export, e.g. export const include = [MainLayout].`,
    );
  }
  return { page: key, component, layout, props: result.props, documentProps };
};

type LoadedPage<M> = {
  key: string;
  page: M;
};

export const respond = async <M, E extends Env>(
  c: Context<E>,
  documentFor: DocumentResolver,
  { key, page }: LoadedPage<M>,
  result: RenderResult | Response,
): Promise<Response> => {
  if (result instanceof Response) {
    return isHelperResponse(result) ? withContextHeaders(c, result) : result;
  }
  const document = await documentFor(c);
  const pageData = toPageData(key, page, result, document.props);
  const response = c.req.raw.headers.has(navigationHeader)
    ? renderToNavigationResponse(result, pageData)
    : await renderToResponse(result, pageData, document);
  return withContextHeaders(c, response);
};
