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

## Node

`crossbuck start` で起動します。

```sh
npm run build
npm start -- --port 3000
```

`crossbuck start` は `dist/client/` の静的ファイルを配信し、それ以外のリクエストを `dist/server/index.js` の `fetch` に渡します。

- `/assets/` 以下のファイルには `Cache-Control: public, max-age=31536000, immutable` を付けます
- `.vite/` 以下は配信しません

## Bun

```sh
bun run build
bun dist/server/index.js
```

`dist/client/` の静的ファイルは配信されません。
