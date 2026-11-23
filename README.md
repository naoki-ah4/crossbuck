# Crossbuck

普通に書けるReactフレームワーク。RSCなし、暗黙動作なし。

Next.js Pages Routerの使いやすさと、React Routerの単純さを掛け合わせることを目指しています。

> **状態: 構想段階です。** まだ実装はなく、このREADMEは設計の宣言です。ここに書かれたAPIは変わる可能性があります。

## 書き方の例

```tsx
// pages/users/[id].tsx
import { render, redirect } from "crossbuck";
import { AdminLayout } from "../../layouts/admin";

export const GET = async ({ params }) => {
  const user = await db.user.find(params.id);
  return render(UserPage, { user }, { layout: AdminLayout });
};

export const POST = async ({ request, params }) => {
  const errors = await saveUser(params.id, await request.formData());
  if (errors) {
    return render(UserPage, { errors }, { layout: AdminLayout, status: 422 });
  }
  return redirect("/users");
};

const UserPage = ({ user, errors }) => {
  // 普通のReactコンポーネント。useStateもuseEffectもそのまま使える
};
```

ファイルの場所がURLになり、HTTPメソッドと同じ名前の関数がリクエストを受け、何を描画するかは `render()` に書いてあります。覚えることはこれで全部です。

## 原則

### 1. そのファイルを読めば挙動がわかる

別のファイルの存在や名前が、このファイルの挙動を変えることはありません。置くだけで配下に適用されるレイアウトや、置くだけで全体に適用されるミドルウェアはありません。使うものは使う場所に書きます。

### 2. 書き方は1通り

ハンドラが返すのは `render()` か `Response` のどちらかです。何も書かなければ何かが描画される、ということはありません。default exportに特別な意味もありません。

### 3. React Server Componentsを使わない

コンポーネントはすべて普通のReactコンポーネントです。サーバーでHTMLにして、ブラウザでハイドレートします。`"use client"` も `"use server"` も書きません。

境界は1本だけです。ハンドラはサーバーだけで動き、ブラウザ向けのバンドルには入りません。コンポーネントはサーバーとブラウザの両方で動きます。

### 4. 型のためにコードを曲げない

型は推論で付けます。型を通すための専用の関数で包んだり、生成されたファイルをimportしたり、という作法を求めません。型安全は大事ですが、書きやすさと読みやすさより上には置きません。

### 5. 利用者を振り回さない

名前を変えない、推奨の書き方を作り直さない、別のプロジェクトと統合しない。一度書いたコードが長く動き続けることを優先します。

## 仕様(予定)

### ルーティング

`root` に渡したディレクトリ(ここでは `/pages`)の中のファイルが、そのままURLになります。

| ファイル                   | URL                                |
| -------------------------- | ---------------------------------- |
| `pages/index.tsx`          | `/`                                |
| `pages/about.tsx`          | `/about`                           |
| `pages/users/[id].tsx`     | `/users/:id`                       |
| `pages/docs/[...slug].tsx` | `/docs/` 以下の1つ以上のセグメント |

### ハンドラ

ページファイルから、HTTPメソッドと同じ名前の関数をexportします(`GET`、`QUERY`、`POST`、`PUT`、`PATCH`、`DELETE`)。どのメソッドでも受けたいときは `ALL` をexportします。メソッドと同じ名前のハンドラがあればそちらが、なければ `ALL` が受けます。

引数は `{ request, params, c }` です。`request` は届いたままのWeb標準の `Request` で、`params` にはURLのセグメントをデコードした文字列が入ります。`[...slug]` の値は、デコードしたセグメントを `/` でつないだ文字列です。`c` はHonoのContextです。

返せるのは次の2つだけです。

- `render(Component, props, options)`: ページを描画する
- `Response`: そのまま返す。`redirect()` や `json()` はこれを作る補助関数

`Response` を返せるので、ページとAPIに区別はありません。JSONを返すハンドラを書けば、それがAPIです。`[...slug]` と `ALL` を組み合わせれば、`/api` 以下を別のフレームワークに任せることもできます。

```ts
// pages/api/[...slug].ts
const api = new Hono().basePath("/api");

export const ALL = ({ request }) => api.fetch(request);
```

ハンドラから `error(status)` を返すと、エラー画面をそのステータスで表示します。

### render

```ts
render(Component, props, { layout, status, headers });
```

- `Component`: 描画するコンポーネント
- `props`: コンポーネントに渡す値
- `layout`: 包むレイアウト。省略すればレイアウトなし

### レイアウト

レイアウトは `children` を受け取るただのコンポーネントで、`render()` の `layout` で指定します。ネストしたければ、レイアウトの中で別のレイアウトを使います。

遷移の前後で同じレイアウトが指定されていれば、レイアウトは再マウントされず、状態が保たれます。ページのコンポーネントは、同じコンポーネントでもURLが変われば再マウントされ、状態はリセットされます。

### レンダリング

サーバーでHTMLを生成し、ブラウザでハイドレートします。ハンドラとそこからしか使われないコードは、ブラウザ向けのバンドルに含まれません。

`crossbuck/client` の `<Link>` でページ間を遷移するときは、ブラウザが次のページの `GET` を呼び、propsだけを受け取って描画します。リダイレクトは遷移先のページまでたどります。ハンドラが `render()` 以外のHTMLを返したときはその内容を表示し、HTMLでもないときはそのURLをブラウザで開き直します。開き直すと `GET` が2回呼ばれるので、`GET` と `QUERY` のハンドラには副作用を持たせないでください。普通の `<a>` は、ブラウザの通常の遷移のままです。

```tsx
import { Link } from "crossbuck/client";

<Link href="/users/1">ユーザー1</Link>;
```

### エラー画面

エラー画面は、`createApp` の `error` で指定します。エラー画面のファイルは `root` の外に置き、`pages.ts` の `import.meta.glob` に含めます。`root` の中のファイルだけがURLになるので、エラー画面のファイルはURLになりません。

```ts
// pages.ts
export const root = "/pages";
export const pages = import.meta.glob(["/pages/**/*.tsx", "/errors/*.tsx"]);

// server.ts
const app = createApp(pages, { root, error: "/errors/error.tsx" });
```

```tsx
// errors/error.tsx
export const GET = ({ status, cause }) => {
  const stack = import.meta.env.DEV ? cause?.stack : undefined;
  return render(ErrorPage, { status, stack }, { status });
};
```

エラー画面は、ページと同じように `GET` をexportします。引数には `status` が加わり、ハンドラで例外が起きたときは `cause` も渡されます。`cause` は本番でも渡されるので、スタックトレースのように見せてはいけない情報は、例のように自分で出し分けます。どのページにも一致しない(404)、ハンドラが `error(status)` を返した(そのステータス)、メソッドのハンドラがない(405)、例外が起きた(500)のいずれでも、このハンドラが呼ばれます。

`error` を指定しなければ、Crossbuckが用意した簡単なエラー画面を表示します。devでは、500のときにスタックトレースも表示します。

### サーバーとブラウザのエントリーポイント

プロジェクトの直下に `vite.config.ts`、`pages.ts`、`server.ts`、`client.ts` を置きます。どれも `create-crossbuck` が作ります。

```ts
// vite.config.ts
import { crossbuck } from "crossbuck/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [crossbuck({ pages: "./pages.ts", server: "./server.ts", client: "./client.ts" })],
});
```

```ts
// pages.ts
export const root = "/pages";
export const pages = import.meta.glob("/pages/**/*.tsx");
```

```ts
// server.ts
import { createApp } from "crossbuck";
import { pages, root } from "./pages";

export default createApp(pages, { root });
```

```ts
// client.ts
import { hydrate } from "crossbuck/client";
import { pages, root } from "./pages";

await hydrate(pages, { root });
```

`pages.ts` の `import.meta.glob` が、ページとエラー画面の一覧です。`root` は、パスを持つページを置くディレクトリです。`crossbuck()` はこのパターンに一致するファイルだけを変換し、ブラウザ向けのコードからハンドラとそこからしか使われないコードを取り除きます。パターンと `root` はこのファイルにだけ書き、`server.ts` と `client.ts` は同じものをimportします。

`server.ts` は、`createApp` が返すHonoのappをdefault exportします。Bun、Deno、Cloudflare Workersがそのまま動かせる形です。ミドルウェアやほかのルートと組み合わせるときは、Honoのappに載せます。

```ts
// server.ts(ミドルウェアを使う例)
const crossbuck = createApp(pages, { root });

const app = new Hono();
app.use(requireLogin);
app.route("/", crossbuck);
app.notFound(crossbuckNotFoundHandler(crossbuck));

export default app;
```

`client.ts` は、ブラウザで最初に読み込まれるファイルです。グローバルなCSSの読み込みや、ブラウザだけで行う初期化もここに書きます。

`import.meta.glob` に `eager: true` を付けなければページごとに別のファイルに分かれ、ブラウザは開いたページの分だけを読み込みます。

### ビルドの出力

`crossbuck build` は次のファイルを出力します。

```
dist/
├─ server/index.js   # server.ts と、そこから使うコードをまとめたもの
└─ client/           # ブラウザ向けのJSとCSS
```

`dist/server/index.js` は、Bun、Deno、Cloudflare Workersでそのまま動かせます。Nodeでは `crossbuck start` が、`dist/client/` の配信と `fetch` の呼び出しを行います。ほかの実行環境では、`dist/client/` は `server.ts` かその実行環境の仕組みで配信します。

## やらないこと

- React Server Components、Server Actions
- 置くだけで適用される特別なファイル(`_layout`、`_app`、`_middleware` など)
- コード生成に頼る型付け
- 独自のデータ取得用語(loader、action、getServerSideProps など)

## 未決事項

- フォーム送信(`POST`)をJavaScriptで行うときの書き方
- 静的生成(SSG)に対応するか
- ライセンス

## 始め方(予定)

```sh
npm create crossbuck@latest my-app
cd my-app
npm run dev
```

生成される `package.json` には次のスクリプトが入ります。

```jsonc
{
  "scripts": {
    "dev": "crossbuck dev",
    "build": "crossbuck build",
    "start": "crossbuck start",
    "xbuck": "crossbuck",
  },
}
```

`xbuck` はその他のコマンドを短く呼ぶためのスクリプトです。フレームワークの機能ではなく、あなたのプロジェクトに書かれたただの1行なので、消しても名前を変えても構いません。

```sh
npm run xbuck -- dev --port 4000
```

## 名前の由来

crossbuckは、踏切に立っているX字の警標のことです。

`render()` を呼んで描画するやり方や、HTTPメソッドごとにハンドラを書くやり方は、Ruby on Railsから借りました。Railsの線路とReactの道路が交わる場所、という意味で踏切の名前を付けています。

ただし、Railsの「設定より規約」は借りていません。踏切では、警報が鳴り、遮断機が下り、何が起きるかが誰にでも見えます。Crossbuckも同じで、起きることはすべて書いてあります。

## 開発

Node.jsで動かし、Viteを基盤にします。このリポジトリの開発にはpnpmを使います。
