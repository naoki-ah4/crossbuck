export type RedirectStatus = 301 | 302 | 303 | 307 | 308;

const helperResponses = new WeakSet<Response>();

const markAsHelperResponse = (response: Response): Response => {
  helperResponses.add(response);
  return response;
};

/** redirect()が作った応答か。ハンドラが自分で作ったResponseと区別する */
export const isHelperResponse = (response: Response): boolean => helperResponses.has(response);

export const redirect = (location: string, status: RedirectStatus = 303): Response =>
  markAsHelperResponse(new Response(null, { status, headers: { Location: location } }));
