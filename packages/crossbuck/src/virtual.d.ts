declare module "virtual:crossbuck/document" {
  export const clientEntryTags: string;
}

declare module "virtual:crossbuck/server-entry" {
  const app: { fetch: (request: Request) => Response | Promise<Response> };
  export default app;
}

declare module "virtual:crossbuck/server-output" {
  const app: { fetch: (request: Request) => Response | Promise<Response> };
  export default app;
}
