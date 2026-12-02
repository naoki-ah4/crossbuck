declare module "virtual:crossbuck/document" {
  export const clientEntryTags: string;
}

type CrossbuckServerApp = { fetch: (request: Request) => Response | Promise<Response> };

declare module "virtual:crossbuck/server-entry" {
  const app: CrossbuckServerApp;
  export default app;
}

declare module "virtual:crossbuck/server-output" {
  const app: CrossbuckServerApp;
  export default app;
}
