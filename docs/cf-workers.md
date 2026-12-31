# Cloudflare Workers

`vite build` が出力する `server/index.js` は Hono のサーバーなので、Workers のエントリーポイントになります。`client/` のファイルは Workers Static Assets で配信します。

Workers Static Assets の配信ディレクトリは `dist/client` です。`dist/client/assets` のファイルは `/assets/...` のパスで配信されます。

## @cloudflare/vite-plugin を使う

新しくプロジェクトを作るときは、Workers 向けのテンプレートを使えます。

```sh
npm create crossbuck@latest my-app -- --template basic-cloudflare-workers
cd my-app
npm install
```

テンプレートから作ると、`wrangler.jsonc` の `name` (Worker 名) にディレクトリ名が入ります。デプロイ前に既存の Worker と名前が重ならないか確認し、必要なら `name` を変えてからビルドしてください。同じ名前を指定すると既存の Worker が更新されます。

既存のプロジェクトに追加するときは、次のようにインストールします。

```sh
npm install -D @cloudflare/vite-plugin wrangler
```

```ts
// vite.config.ts
import { cloudflare } from "@cloudflare/vite-plugin";
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts", devServer: false }),
    cloudflare({ viteEnvironment: { name: "ssr" } }),
  ],
});
```

- `viteEnvironment` に `ssr` を指定して、サーバー向けの環境を Worker にします
- 開発サーバーでも、リクエストは `cloudflare()` が workerd で動かした Worker に渡します。そのため `crossbuck()` には `devServer: false` を指定し、リクエストを受けないようにします

`wrangler.jsonc` の `main` には、`crossbuck()` の `server` と同じファイルを書きます。

```jsonc
// wrangler.jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "my-app",
  "main": "./server.ts",
  "compatibility_date": "2026-11-01",
}
```

`assets` は書きません。プラグインが、`dist/client` を配信ディレクトリにした `dist/server/wrangler.json` を出力し、wrangler はそれを読みます。

```sh
npm run build
npx wrangler dev
npx wrangler deploy
```

## バインディングを使う

KVやD1などのバインディングは、ハンドラの `c.env` で読みます。

```tsx
// pages/index.tsx
import { render, type Handler } from "crossbuck";

type AppEnv = { Bindings: { GREETING: string } };

export const GET: Handler<AppEnv> = ({ c }) => render(HomePage, { message: c.env.GREETING });

const HomePage = ({ message }: { message: string }) => <h1>{message}</h1>;
```

`cloudflare()` を使うと、開発サーバーでも `c.env` に `wrangler.jsonc` のバインディングが入ります。`cloudflare()` を使わずに wrangler に `server/index.js` を渡すときは、開発サーバーが Node で動くので、バインディングは入りません。ビルドしてから `npx wrangler dev` で確かめます。

## wrangler に server/index.js を渡す

`@cloudflare/vite-plugin` を使わずに、ビルドの出力をそのまま wrangler に渡すこともできます。

```ts
// vite.config.ts
import { crossbuck } from "crossbuck/vite";
import { defaultServerConditions, defineConfig } from "vite";

export default defineConfig({
  plugins: [crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts" })],
  environments: { ssr: { resolve: { conditions: ["workerd", ...defaultServerConditions] } } },
});
```

サーバー向けのビルドの `resolve.conditions` に `workerd` を足します。

```jsonc
// wrangler.jsonc
{
  "name": "my-app",
  "main": "./dist/server/index.js",
  "compatibility_date": "2026-11-01",
  "assets": { "directory": "./dist/client" },
}
```

`build.outDir` を変えたときは、`main` と `assets.directory` もそれに合わせます。

```sh
npm run build
npx wrangler dev
npx wrangler deploy
```
