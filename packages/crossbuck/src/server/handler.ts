import { type Context, type Env } from "hono";
import { type BlankEnv } from "hono/types";
import type { ErrorStatus, ErrorResult } from "./error.js";
import type { RenderResult } from "./render.js";

export type HandlerContext<E extends Env = BlankEnv> = {
  request: Request;
  params: Record<string, string>;
  /** HonoのContext */
  c: Context<E>;
};

export type ErrorHandlerContext<E extends Env = BlankEnv> = HandlerContext<E> & {
  status: ErrorStatus;
  /** ハンドラや描画で起きた例外。それ以外はundefined */
  cause: Error | undefined;
};

export type HandlerResult = RenderResult | Response | ErrorResult;

export type Handler<E extends Env = BlankEnv> = (context: HandlerContext<E>) => HandlerResult | Promise<HandlerResult>;

export type ErrorHandler<E extends Env = BlankEnv> = (
  context: ErrorHandlerContext<E>,
) => HandlerResult | Promise<HandlerResult>;
