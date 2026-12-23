# はじめに

最初のページを表示し、ページを足して行き来し、本番として動かすまでを順に進めます。

## 1. プロジェクトを作る

Node.js 24以上が必要です。

```sh
npm create crossbuck@latest my-app
cd my-app
npm install
```

`create-crossbuck` が、動くのに必要なファイルと最初のページ `pages/index.tsx` を作ります。依存パッケージは入れないので、`npm install` で入れます。手で用意するときは、[installation.md](./installation.md) の手順で進めてください。

## 2. 開発サーバーを起動する

```sh
npm run dev
```

ブラウザで `http://localhost:3000` を開くと、`pages/index.tsx` が表示されます。

```tsx
// pages/index.tsx
import { render } from "crossbuck";

export const GET = () => render(HomePage, { message: "Hello, Crossbuck!" });

const HomePage = ({ message }: { message: string }) => <h1>{message}</h1>;
```

`GET` がこのページへのGETリクエストを受けるハンドラです。`render()` で、描画するコンポーネントとpropsを返します。ファイルを保存すると、ブラウザに反映されます。コンポーネントや `GET` を書き換えたときは、`GET` を実行し直し、`useState` などの状態を残したまま新しいpropsで描画します。

## 3. ページを足す

`pages/about.tsx` を作ると、`/about` で開けます。

```tsx
// pages/about.tsx
import { render } from "crossbuck";

export const GET = () => render(AboutPage, {});

const AboutPage = () => <h1>About</h1>;
```

`pages/` 内のファイルの場所がそのままパスになります。

## 4. パスから値を受け取る

ファイル名を `[ ]` で囲むと、パスのその部分を `params` で受け取れます。

```tsx
// pages/hello/[name].tsx
import { render, type Handler } from "crossbuck";

export const GET: Handler = ({ params }) => render(HelloPage, { name: params.name ?? "" });

const HelloPage = ({ name }: { name: string }) => <h1>Hello, {name}!</h1>;
```

`/hello/alice` を開くと `Hello, alice!`、`/hello/bob` を開くと `Hello, bob!` と表示されます。データベースからの読み込みのように、サーバーでしかできない処理もハンドラに書けます。ハンドラはブラウザ向けのコードには含まれません。

## 5. ページを行き来する

共通のナビゲーションをレイアウトに書き、`<Link>` でリンクします。

```tsx
// layouts/main.tsx
import { Link } from "crossbuck/client";
import type { ReactNode } from "react";

export const MainLayout = ({ children }: { children: ReactNode }) => (
  <>
    <nav>
      <Link href="/">Home</Link> <Link href="/about">About</Link> <Link href="/hello/alice">Hello</Link>
    </nav>
    <main>{children}</main>
  </>
);
```

各ページの `render()` で、このレイアウトを指定します。

```tsx
// pages/about.tsx
import { MainLayout } from "../layouts/main";

export const GET = () => render(AboutPage, {}, { layout: MainLayout });
```

リンクを押すと、ページを読み直さずに表示が切り替わります。

## 6. 本番として動かす

```sh
npm run build
npm start
```

`build` が `dist/` に出力し、`server/node.js` がそれをNodeで起動します。
