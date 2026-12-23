# Document

Documentは、`<html>`、`<head>`、`<body>` を描画するコンポーネントです。`children` にレイアウトとページを描画します。

```tsx
// pages.tsx
import type { DocumentProps } from "crossbuck";

export const root = "/pages";
export const pages = import.meta.glob("/pages/**/*.tsx");

export const Document = ({ children }: DocumentProps) => (
  <html lang="ja">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
    </head>
    <body>{children}</body>
  </html>
);
```

同じDocumentを `createApp()` と `hydrate()` の `document` に渡します。どちらも省略できず、渡さないとエラーになります。

```ts
// server.ts
import { createApp } from "crossbuck";
import { Document, pages, root } from "./pages";

export default createApp(pages, { root, document: Document });
```

```ts
// client.ts
import "@vitejs/plugin-react/preamble";
import { hydrate } from "crossbuck/client";
import { Document, pages, root } from "./pages";

await hydrate(pages, { root, document: Document });
```

- 初回のHTMLは、Documentを含めてReactで描画します。ブラウザでは `document` 全体をハイドレートします
- Crossbuckは、ブラウザの入口を読み込む `<script>` と `<link>` を足し、`<body>` の中にページデータを埋め込む `<script>` を置きます
- 通常の404・405・500画面と、`createApp` の `error` で指定したエラー画面([errors.md](./errors.md))も、Documentで包みます

## リクエストごとにpropsを決める

`createApp()` の `documentProps` に関数を渡すと、その戻り値をDocumentのpropsにします。

```tsx
// pages.tsx
export const Document = ({ lang, children }: DocumentProps & { lang: string }) => (
  <html lang={lang}>
    <head>
      <meta charSet="utf-8" />
    </head>
    <body>{children}</body>
  </html>
);
```

```ts
// server.ts
import { createApp } from "crossbuck";
import { Document, pages, root } from "./pages";

export default createApp(pages, {
  root,
  document: Document,
  documentProps: ({ c }) => ({ lang: c.req.path.startsWith("/en/") ? "en" : "ja" }),
});
```

- `documentProps` は `{ request, c }` を受け取り、propsのオブジェクトを返します。`Promise` を返してもかまいません
- `documentProps` を省略すると、Documentには `children` のほかにpropsを渡しません
- サーバーが決めたpropsはページデータでブラウザに渡し、初回の表示にも、ページ内遷移と戻る・進むにも使います。言語の違うページへ遷移すると、`<html lang>` は遷移先の値になります
- propsはJSONにしてブラウザに渡すので、JSONにできる値だけを返します
- `documentProps` で例外が起きたときは、Documentを使わない簡単なエラー画面を500で表示し、そのエラーを `console.error` でログに出します

## `<title>` と `<meta>`

ページやレイアウトに書いた `<title>` と `<meta>` は、Reactが `<head>` に出します。

```tsx
const UserPage = ({ user }: { user: User }) => (
  <>
    <title>{user.name}</title>
    <meta name="description" content={user.bio} />
    <h1>{user.name}</h1>
  </>
);
```
