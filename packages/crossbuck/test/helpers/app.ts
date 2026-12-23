import type { Env } from "hono";
import type { BlankEnv } from "hono/types";
import {
  createApp,
  type AppOptions,
  type ErrorHandler,
  type Handler,
  type HttpMethod,
  type PageLoaders,
} from "crossbuck";
import { componentsExportName } from "../../src/shared/page-exports.js";
import { TestDocument } from "./document.js";

export type TestPage<E extends Env = BlankEnv> = Partial<Record<Exclude<HttpMethod, "GET"> | "ALL", Handler<E>>> & {
  /** ページのGETか、エラー画面のGET */
  GET?: Handler<E> | ErrorHandler<E>;
  /** render()に渡すコンポーネントとレイアウト。本来はViteのプラグインがページに登録する */
  components?: Record<string, object>;
  include?: readonly object[];
};

export const page =
  <E extends Env = BlankEnv>({ components, ...handlers }: TestPage<E>) =>
  async (): Promise<object> =>
    components ? { ...handlers, [componentsExportName]: components } : handlers;

export const createTestApp = (
  pages: PageLoaders<object>,
  options: Partial<Pick<AppOptions, "root" | "error">> = {},
) => {
  const app = createApp(pages, { root: "/pages", document: TestDocument, ...options });
  return (path: string, init?: RequestInit) => app.fetch(new Request(`http://localhost${path}`, init));
};
