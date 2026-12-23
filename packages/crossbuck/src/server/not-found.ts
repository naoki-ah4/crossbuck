import { Hono, type Context, type Env } from "hono";

/** どのEnvのHonoのappのnotFoundにも渡せる */
export type NotFoundHandler = <E extends Env>(c: Context<E>) => Promise<Response>;

export const notFoundHandlerKey = Symbol("crossbuck.notFoundHandler");

export type CrossbuckApp = Hono & {
  readonly [notFoundHandlerKey]: NotFoundHandler;
};

/** createAppで作ったappのエラー画面を404で表示する。Honoのappに載せたとき、親の `notFound` に渡す */
export const crossbuckNotFoundHandler = (app: CrossbuckApp): NotFoundHandler => app[notFoundHandlerKey];
