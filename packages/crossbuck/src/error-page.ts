type StatusRange<End extends number, Statuses extends number[] = []> = Statuses["length"] extends End
  ? Statuses[number]
  : StatusRange<End, [...Statuses, Statuses["length"]]>;

/** 400から599までのステータス */
export type ErrorStatus = Exclude<StatusRange<600>, StatusRange<400>>;

export const isErrorStatus = (status: number): status is ErrorStatus =>
  Number.isInteger(status) && status >= 400 && status <= 599;

const statusTexts = new Map<number, string>([
  [400, "Bad Request"],
  [401, "Unauthorized"],
  [403, "Forbidden"],
  [404, "Not Found"],
  [405, "Method Not Allowed"],
  [409, "Conflict"],
  [410, "Gone"],
  [422, "Unprocessable Content"],
  [429, "Too Many Requests"],
  [500, "Internal Server Error"],
  [501, "Not Implemented"],
  [502, "Bad Gateway"],
  [503, "Service Unavailable"],
  [504, "Gateway Timeout"],
]);

const escapeHtml = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const isDevelopment = (): boolean => import.meta.env?.DEV === true;

export const toError = <T>(thrown: T): Error => (thrown instanceof Error ? thrown : new Error(String(thrown)));

export const builtInErrorResponse = (status: ErrorStatus, cause: Error | undefined): Response => {
  const statusText = statusTexts.get(status);
  const title = statusText ? `${status} ${statusText}` : String(status);
  const details = isDevelopment() && cause ? `<pre>${escapeHtml(cause.stack ?? cause.message)}</pre>` : "";
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1>${details}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
};
