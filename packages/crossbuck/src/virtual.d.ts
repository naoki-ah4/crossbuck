declare module "virtual:crossbuck/document" {
  /** ブラウザの入口が読み込むファイルのURL */
  export const clientEntry: {
    modules: string[];
    preloads: string[];
    styles: string[];
    /** ページのキーごとの、ページのモジュールが読み込むCSSのURL */
    pageStyles: Record<string, string[]>;
  };
}

declare module "virtual:crossbuck/server-entry" {
  const app: { fetch: (request: Request) => Response | Promise<Response> };
  export default app;
}
