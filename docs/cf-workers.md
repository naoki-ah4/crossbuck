# Cloudflare Workers

`crossbuck build` が出力する `server/index.js` は Hono のサーバーなので、Workers のエントリーポイントになります。`client/` のファイルは Workers Static Assets で配信するので、`crossbuck()` の `serveClient` を `false` にします。

Workers Static Assets の配信ディレクトリは `dist/client` です。`dist/client/assets` のファイルは `/assets/...` のパスで配信されます。

## @cloudflare/vite-plugin を使う

```sh
npm install -D @cloudflare/vite-plugin wrangler
```

```ts
// vite.config.ts
import { cloudflare } from "@cloudflare/vite-plugin";
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  plugins: [
    crossbuck({ pages: "./pages.ts", server: "./server.ts", client: "./client.ts", serveClient: false }),
    command === "build" && cloudflare({ viteEnvironment: { name: "ssr" } }),
  ],
}));
```

- `viteEnvironment` に `ssr` を指定して、`crossbuck build` がビルドするサーバー向けの環境を Worker にします
- `cloudflare()` はビルドのときだけ使います。`crossbuck dev` は Node で動きます

`wrangler.jsonc` の `main` には、`crossbuck()` の `server` と同じファイルを書きます。

```jsonc
// wrangler.jsonc
{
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

## wrangler に server/index.js を渡す

`@cloudflare/vite-plugin` を使わずに、ビルドの出力をそのまま wrangler に渡すこともできます。

```ts
// vite.config.ts
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [crossbuck({ pages: "./pages.ts", server: "./server.ts", client: "./client.ts", serveClient: false })],
});
```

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
