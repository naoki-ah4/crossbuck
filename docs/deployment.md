# ビルドと実行

## ビルドの出力

`vite build` は次のように出力します。

```
dist/
├─ client/   # ブラウザ向けのファイル。サイトのルートから配信する
└─ server/   # サーバー。index.js がエントリーポイント
```

### NODE_ENV

サーバー向けの出力の `process.env.NODE_ENV` は、ビルドしたときの `NODE_ENV` に置き換えます。指定がなければ `production` です。

### 依存パッケージ

`dependencies` のパッケージは、サーバー向けの出力にまとめます。動かすときに要るのは `dist/` と、`"type": "module"` のある `package.json` です。

## 出力先

`vite.config.ts` の `build.outDir` に出力します。指定がなければ `dist/` です。

## Node

`server/index.js` と `client/` を配信するファイルを書き、サーバー向けのビルドの入口に足します。

```ts
// node.ts
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { crossbuckNotFoundHandler } from "crossbuck";
import { Hono } from "hono";
import crossbuck from "./server";

const app = new Hono();
app.use(serveStatic({ root: "./dist/client" }));
app.route("/", crossbuck);
app.notFound(crossbuckNotFoundHandler(crossbuck));

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) });
```

```ts
// vite.config.ts
export default defineConfig({
  plugins: [crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts" })],
  environments: { ssr: { build: { rolldownOptions: { input: { node: "./node.ts" } } } } },
});
```

```sh
npm install @hono/node-server
npm run build
node dist/server/node.js
```

## Bun

```sh
bun run build
bun dist/server/node.js
```

## Cloudflare Workers

`client/` を Workers Static Assets で配信します。設定は、`@cloudflare/vite-plugin` を使うものと、`server/index.js` をそのまま wrangler に渡すものの2通りあります。詳しくは [Cloudflare Workers](./cf-workers.md) を読んでください。
