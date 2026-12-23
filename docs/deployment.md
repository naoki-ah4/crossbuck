# ビルドと実行

## ビルドの出力

`crossbuck build` は次のように出力します。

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

## 静的ファイルの配信

`crossbuck()` の `serveClient` が `true`(既定)のとき、`server/index.js` の `fetch` は、Vite の `base` を付けた URL で `client/` にあるファイルへの `GET` と `HEAD` に応え、それ以外のリクエストを自分の `fetch` に渡します。NodeでもBunでも同じです。

`base` を付けない URL では `client/` のファイルを配信しません。`base` が `/` で始まらないときは、`/` として扱います。

`/assets/` 以下のファイルには `Cache-Control: public, max-age=31536000, immutable` を付けます。

CDNなどで `client/` を配信するときは、`serveClient: false` にします。

```ts
crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts", serveClient: false });
```

## Node

`server/node.js` が `server/index.js` を読み込んで待ち受けます。

```sh
npm run build
node dist/server/node.js --port 3000
```

ポートは、引数 `--port <PORT>`、環境変数 `PORT`、3000 の順に決まります。

## Bun

```sh
bun run build
bun dist/server/index.js
```

## Cloudflare Workers

`client/` を Workers Static Assets で配信し、`serveClient` は `false` にします。設定は、`@cloudflare/vite-plugin` を使うものと、`server/index.js` をそのまま wrangler に渡すものの2通りあります。詳しくは [Cloudflare Workers](./cf-workers.md) を読んでください。
