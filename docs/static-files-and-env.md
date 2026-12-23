# 静的ファイルと環境変数

どちらもViteの機能です。Crossbuckで使うときに要る点をまとめます。

## 静的ファイル

### public/

`public/` に置いたファイルは、名前を変えずにサイトのルートから配信します。`public/robots.txt` は `/robots.txt` で開けます。`favicon.ico` のように、URLが決まっているファイルを置きます。

`crossbuck build` は、`public/` のファイルを `dist/client/` にコピーします。同じパスのページがあるときは、ファイルを返します。

### コンポーネントから読み込む

画像などをimportすると、そのファイルのURLになります。

```tsx
// pages/index.tsx
import { render } from "crossbuck";
import logo from "../assets/logo.png";

export const GET = () => render(HomePage, {});

const HomePage = () => <img src={logo} alt="ロゴ" />;
```

ビルドすると、ファイル名に内容のハッシュが付き、`/assets/` 以下に出力されます。内容が変わるとURLも変わるので、長くキャッシュできます([deployment.md](./deployment.md))。小さなファイルは、URLの代わりにデータURLとして埋め込まれます。

## 環境変数

### サーバーだけで使う値

ハンドラで `process.env` を読みます。ハンドラはブラウザ向けのコードに含まれないので、APIキーなどの秘密の値も使えます。ただし、`render()` のpropsに渡した値はブラウザに届きます([rendering.md](./rendering.md))。

```ts
import { json } from "crossbuck";

export const GET = async () => {
  const response = await fetch("https://api.example.com/items", {
    headers: { Authorization: `Bearer ${process.env.API_KEY}` },
  });
  return json(await response.json());
};
```

`.env` は `process.env` に読み込まれません。使うときは、Nodeの機能で読み込みます。

- 開発サーバー: `vite.config.ts` の先頭で `process.loadEnvFile()` を呼びます。`.env` がなければエラーになります
- 本番: `node --env-file=.env dist/server/node.js` で起動します

Cloudflare Workersでは、`c.env` を読みます([cf-workers.md](./cf-workers.md))。

### ブラウザでも使う値

名前が `VITE_` で始まる変数は、コンポーネントでも `import.meta.env` で読めます。`.env` に書いた値も読めます。値はビルドしたときにコードに埋め込まれ、誰でも読めるので、秘密の値は入れません。

```tsx
const Footer = () => <footer>{import.meta.env.VITE_SITE_NAME}</footer>;
```
