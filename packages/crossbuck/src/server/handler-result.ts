import { type ErrorResult } from "./error.js";
import type { HandlerResult } from "./handler.js";
import { isObject } from "../shared/guards.js";

export const isErrorResult = (result: HandlerResult): result is ErrorResult =>
  !(result instanceof Response) && result.kind === "error";

const isHandlerResult = <V>(value: V): value is V & HandlerResult =>
  value instanceof Response ||
  (isObject(value) &&
    "kind" in value &&
    (value.kind === "render" || (value.kind === "error" && "status" in value && typeof value.status === "number")));

export const toHandlerResult = async <R>(key: string, returned: R): Promise<HandlerResult> => {
  const result = await returned;
  if (!isHandlerResult(result)) {
    throw new Error(`The handler in ${key} must return render(), a Response, or error()`);
  }
  return result;
};
