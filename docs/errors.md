# エラー画面

## エラー画面を指定する

エラー画面は `createApp` の `error` で指定します。

```tsx
// pages.tsx
import type { DocumentProps } from "crossbuck";

export const root = "/pages";
export const pages = import.meta.glob(["/pages/**/*.tsx", "/errors/*.tsx"]);
export const Document = ({ children }: DocumentProps) => (
  <html>
    <body>{children}</body>
  </html>
);
```

```ts
// server.ts
import { createApp } from "crossbuck";
import { Document, pages, root } from "./pages";

const app = createApp(pages, { root, document: Document, error: "/errors/error.tsx" });
```

```ts
// client.ts
import "@vitejs/plugin-react/preamble";
import { hydrate } from "crossbuck/client";
import { Document, pages, root } from "./pages";

await hydrate(pages, { root, document: Document });
```

- エラー画面のファイルは `pages.tsx` の `import.meta.glob` に含め、そのキー(`/errors/error.tsx` のように `/` から始まるパス)を `error` に渡します

## エラー画面のファイル

エラー画面はページと同じように `GET` をexportし、`render()` を返します。

```tsx
// errors/error.tsx
import { render, type ErrorHandlerContext } from "crossbuck";

export const GET = ({ status }: ErrorHandlerContext) => render(ErrorPage, { status });

const ErrorPage = ({ status }: { status: number }) => (
  <h1>{status === 404 ? "ページが見つかりません" : "エラーが起きました"}</h1>
);
```

`GET` は、ページの `{ request, params, c }` に加えて、次のものを受け取ります。`params` は空です。

- `status`: エラーのステータス
- `cause`: ハンドラや描画で例外が起きたとき(500)のエラー。devでも本番でも渡します。それ以外は `undefined`

`render()` で `status` を指定しなければ、エラーの `status` を使います。`Response` を返せば、そのまま返します。

## エラー画面を表示する場面

| 場面                                  | `status`                     |
| ------------------------------------- | ---------------------------- |
| パスがどのページにも一致しない        | 404                          |
| ハンドラが `error(status)` を返した   | 指定したステータス           |
| ハンドラが `HTTPException` を投げた   | `HTTPException` のステータス |
| そのメソッドのハンドラも `ALL` もない | 405                          |
| ハンドラや描画で例外が起きた          | 500                          |

Honoのappに載せたときは、どのページにも一致しない404を親のappの `notFound` が決めます。[hono.md](./hono.md)

## error()

ハンドラから `error(status)` を返すと、エラー画面をそのステータスで表示します。`status` は400から599です。

```ts
import { error, render, type Handler } from "crossbuck";

export const GET: Handler = async ({ params }) => {
  const user = await findUser(params.id);
  return user ? render(UserPage, { user }) : error(404);
};
```

## errorを指定しないとき

`error` を指定しなければ、Crossbuckが用意した簡単なエラー画面を表示します。devでは500のときにスタックトレースも表示します。

どちらのエラー画面も、`createApp` の `document` で包みます([document.md](./document.md))。

エラー画面の中で例外が起きたときも、Crossbuckのエラー画面を500で表示します。

## ログ

ハンドラや描画で例外が起きたときと、エラー画面の中で例外が起きたときは、そのエラーを `console.error` でログに出します。
