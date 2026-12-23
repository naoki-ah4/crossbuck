# インストール

## create-crossbuckで作る

```sh
npm create crossbuck@latest my-app
```

Node.js 24以上が必要です。

テンプレートは、GitHubにある [`examples/`](https://github.com/naoki-ah4/crossbuck/tree/main/examples) を、`create-crossbuck` と同じバージョンのタグ(`v0.0.0` など)から取得します。省略すると `examples/basic-node` を使います。`my-app` は空のディレクトリか、まだないディレクトリを指定してください。

`--template` で別のテンプレートを選べます。`./`、`../`、`/` で始まる値はローカルのディレクトリとして扱います。

```sh
npm create crossbuck@latest my-app -- --template playground
npm create crossbuck@latest my-app -- --template ./path/to/template
```

`--template` の前の `--` は、npmが引数を `create-crossbuck` に渡すために要ります。pnpm、Yarn、Bunでは付けません。pnpmとBunで付けると `--template` が無視され、`basic-node` になります。

作られた `package.json` の `name` はディレクトリ名になり、`crossbuck` の依存は `create-crossbuck` と同じバージョンの `^` 指定になります。

## 手動で用意する

### 1. パッケージを入れる

Node.js 24以上が必要です。

```sh
npm install crossbuck hono react react-dom
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom
```

`crossbuck` は `hono`、`react`、`react-dom`、`vite` をpeerDependenciesとして使います。対応するバージョンは次のとおりです。

| パッケージ           | バージョン |
| -------------------- | ---------- |
| `hono`               | 5          |
| `react`、`react-dom` | 19         |
| `vite`               | 8          |

### 2. package.json

`"type": "module"` を指定し、スクリプトを足します。

```json
{
  "type": "module",
  "scripts": {
    "dev": "crossbuck dev",
    "build": "crossbuck build",
    "start": "node dist/server/node.js"
  }
}
```

`crossbuck build` が出力するサーバーのファイルはESモジュールなので、`"type": "module"` が必要です。

### 3. ページの一覧とDocumentを書く

ページと、使うならエラー画面を `import.meta.glob` で読み込むファイルを1つ作ります。ファイルの名前と場所は自由です。HTMLの `<html>`、`<head>`、`<body>` を描画するDocumentも、ここに書きます。

```tsx
// pages.tsx
import type { DocumentProps } from "crossbuck";

export const root = "/pages";
export const pages = import.meta.glob("/pages/**/*.tsx");

export const Document = ({ children }: DocumentProps) => (
  <html lang="en">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
    </head>
    <body>{children}</body>
  </html>
);
```

`import.meta.glob` のパターンはこのファイルにだけ書き、サーバーとブラウザのエントリーポイントはここからimportします。パターンには次の制限があります。

- 文字列のリテラルか、文字列のリテラルの配列で書きます。変数は使えません
- `/`(rootから)、`./`、`../`(このファイルのあるディレクトリから)のどれかで始めます
- `!` で始めると、一致したファイルを除きます
- オプションのうち、`base`、`exhaustive`、`caseSensitive` は使えません
- `eager: true` は付けません。付けなければページごとに別のファイルに分かれ、ブラウザは開いたページの分だけを読み込みます

ルートパスに対応するディレクトリを `root` に指定してください。Documentについては [document.md](./document.md) を読んでください。

### 4. サーバーのエントリーポイントを書く

```ts
// server.ts
import { createApp } from "crossbuck";
import { Document, pages, root } from "./pages";

export default createApp(pages, { root, document: Document });
```

`createApp` はHonoのappを返します。ミドルウェアやほかのルートと組み合わせるときは、[hono.md](./hono.md) を読んでください。

### 5. ブラウザのエントリーポイントを書く

```ts
// client.ts
import "@vitejs/plugin-react/preamble";
import { hydrate } from "crossbuck/client";
import { Document, pages, root } from "./pages";

await hydrate(pages, { root, document: Document });
```

最初の行は、devで `@vitejs/plugin-react` がコンポーネントを差し替えるための準備です。ほかのimportより前に書きます。ないと、devでハイドレートされません。

グローバルなCSSの読み込みや、ブラウザだけで行う初期化もここに書きます。

### 6. vite.config.ts

`react()` と `crossbuck()` をプラグインに入れ、`crossbuck()` には3つのファイルの場所をrootからの相対パスで渡します。

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    crossbuck({
      pages: "./pages.tsx",
      server: "./server.ts",
      client: "./client.ts",
    }),
  ],
});
```

- `pages`: ページの一覧のファイル。`crossbuck()` はこのファイルの `import.meta.glob` のパターンに一致するファイルだけを変換し、ブラウザ向けのコードからハンドラを取り除きます。devでこのファイルを書き換えると、パターンを読み直してブラウザを再読み込みします
- `server`: サーバーのエントリーポイント。`crossbuck build` はここからサーバー向けの出力を作ります
- `client`: ブラウザのエントリーポイント。HTMLはここを読み込む `<script>` を含みます

`react()` を入れると、devでコンポーネントを書き換えたときに、`useState` などの状態を残したまま差し替わります。使わないときは、`react()` と `client.ts` の最初の行の両方を外します。その場合は、書き換えるたびにページ全体を読み直します。

`crossbuck dev` と `crossbuck build` は、`crossbuck()` が入っていなければエラーで止まります。

### 7. tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["vite/client"]
  }
}
```

`import.meta.glob` と `import.meta.env` の型は `vite/client` にあります。`skipLibCheck` を外すと、Viteの型定義が使うNodeの型などが見つからず、エラーになります。

ハンドラで `process` や `node:fs` のようなNodeのAPIを使うときは、`@types/node` を入れて `types` に `"node"` を足します。

### 8. 最初のページを書いて起動する

```tsx
// pages/index.tsx
import { render } from "crossbuck";

export const GET = () => render(HomePage, { message: "Hello, Crossbuck!" });

const HomePage = ({ message }: { message: string }) => <h1>{message}</h1>;
```

```sh
npm run dev
```

`http://localhost:3000` で表示されます。

### ここまでのファイル

```
my-app/
├─ package.json
├─ tsconfig.json
├─ vite.config.ts
├─ pages.tsx
├─ server.ts
├─ client.ts
└─ pages/
   └─ index.tsx
```
