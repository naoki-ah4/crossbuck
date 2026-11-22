export type ErrorStatus = 400 | 404 | 405 | 500

const statusTexts = {
  400: "Bad Request",
  404: "Not Found",
  405: "Method Not Allowed",
  500: "Internal Server Error",
} satisfies Record<ErrorStatus, string>

const escapeHtml = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

const isDevelopment = (): boolean => import.meta.env?.DEV === true

export const toError = <T>(thrown: T): Error => (thrown instanceof Error ? thrown : new Error(String(thrown)))

export const builtInErrorResponse = (status: ErrorStatus, error: Error | undefined): Response => {
  const title = `${status} ${statusTexts[status]}`
  const details = isDevelopment() && error ? `<pre>${escapeHtml(error.stack ?? error.message)}</pre>` : ""
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1>${details}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  )
}
