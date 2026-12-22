# Honoと組み合わせる

`createApp` はHonoのappを返します。

## Honoのappに載せる

`app.route()` で載せます。

```ts
// server.ts
import { Hono } from "hono";
import { logger } from "hono/logger";
import { createApp, crossbuckNotFoundHandler } from "crossbuck";
import { Document, pages, root } from "./pages";

const crossbuck = createApp(pages, { root, document: Document });

const app = new Hono();
app.use(logger());
app.get("/health", (c) => c.text("ok"));
app.route("/", crossbuck);
app.notFound(crossbuckNotFoundHandler(crossbuck));

export default app;
```

- ミドルウェアは、`app.route()` より前に親のappに `use` します
- どのルートにも一致しない404は、親のappの `notFound` が決めます。`crossbuckNotFoundHandler()` を渡すと、Crossbuckのエラー画面を表示します

## エラー画面を表示する範囲

ページのハンドラと描画で起きた例外は、Crossbuckのエラー画面で表示します。親のappのミドルウェアやルートで起きた例外は、親のappの `onError` が受けます。

## ハンドラでContextを使う

ハンドラは `c` でHonoのContextを受け取ります。親のappのミドルウェアが `c.set()` した値は、`c.var` で読めます。

```ts
// pages/me.tsx
import { render, type Handler } from "crossbuck";

type AppEnv = { Variables: { user: User } };

export const GET: Handler<AppEnv> = ({ c }) => render(MePage, { user: c.var.user });
```

## ベースパス

`app.route()` に `/` 以外のパスを渡すと、ページのパスの前にそのパスが付きます。

```ts
// server.ts
app.route("/blog", crossbuck);
```

```ts
// client.ts
await hydrate(pages, { root, document: Document, basePath: "/blog" });
```

- `hydrate()` の `basePath` には、`app.route()` に渡したものと同じパスを渡します
- `<Link>` の `href`、`navigate()`、`redirect()` には、ベースパスを含めたパスを書きます
- JSとCSSのURLは、Viteの `base` で指定します
