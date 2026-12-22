# コマンド

## crossbuck dev

開発サーバーを起動します。

```sh
npm run dev
npm run dev -- --port 4000
```

ポートは `--port` で指定します。省略すると3000です。環境変数 `PORT` と、`vite.config.ts` の `server.port` は使いません。

## crossbuck build

本番向けにビルドします。出力は [deployment.md](./deployment.md) を読んでください。

```sh
npm run build
```

## node dist/server/node.js

ビルドしたサーバーをNodeで起動します。

```sh
npm start
npm start -- --port 4000
```

ポートは、引数 `--port <PORT>`、環境変数 `PORT`、3000の順に決まります。
