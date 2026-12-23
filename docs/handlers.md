# ハンドラ

## 書き方

ページファイルから、HTTPメソッドと同じ名前の関数をexportします。

```ts
// pages/users/[id].tsx
import { redirect, render, type Handler } from "crossbuck";

export const GET: Handler = async ({ params }) => render(UserPage, { user: await findUser(params.id) });

export const POST: Handler = async ({ request, params }) => {
  await saveUser(params.id, await request.formData());
  return redirect(`/users/${params.id}`);
};
```

フォームの送信を受ける書き方は、[forms.md](./forms.md) にあります。

使えるメソッドは `GET`、`QUERY`、`POST`、`PUT`、`PATCH`、`DELETE`、`HEAD`、`OPTIONS` です。

### ALL

すべてのメソッドを受けたいときは `ALL` をexportします。メソッドと同じ名前のハンドラがあれば、そちらを優先します。どちらもなければ405で、そのページが受けられるメソッドを `Allow` ヘッダーに並べます。

### HEAD

`HEAD` をexportできます。exportしていなければ `GET` が、`GET` もなければ `ALL` が受けます。どの場合も、本文は返しません。

### OPTIONS

`OPTIONS` をexportできます。exportしていなければ `ALL` が受けます。`ALL` もなければ、そのページが受けられるメソッドを `Allow` ヘッダーに並べ、204で返します。

## 受け取るもの

ハンドラは `{ request, params, c }` を受け取ります。

- `request`: Web標準の `Request` です。届いたまま渡され、URLはデコードされません。
- `params`: パスの動的なセグメントの値です。値はデコード済みの文字列です。パーセントエンコードが壊れている部分は、デコードせずにそのまま入ります。
- `c`: HonoのContextです。[hono.md](./hono.md)

### 型

`Handler` 型で、ハンドラに型を付けられます。`c` の型は、HonoのEnvを渡して付けます。

```ts
import { render, type Handler } from "crossbuck";

type AppEnv = { Variables: { user: User } };

export const GET: Handler<AppEnv> = ({ c }) => render(UserPage, { user: c.var.user });
```

## 返せるもの

| 返すもの                            | 結果                                                             |
| ----------------------------------- | ---------------------------------------------------------------- |
| `render(Component, props, options)` | ページを描画します。[rendering.md](./rendering.md)               |
| `Response`                          | そのまま返します                                                 |
| `error(status)`                     | エラー画面をそのステータスで表示します。[errors.md](./errors.md) |

`Response` を作る補助関数があります。

- `redirect(location, status)`: リダイレクトします。`status` は301、302、303、307、308のどれかで、省略すると303です
- `json(data, init)`: `data` をJSONにした `Response` を返します。`init` には `Response` と同じく `status` や `headers` を渡せます

`Response` を返せるので、ページとAPIに区別はありません。

ハンドラで例外が起きると、そのエラーをログに出し、エラー画面を500で表示します。Honoの `HTTPException` を投げたときは、エラー画面をそのステータスで表示します。`HTTPException` に `res` を渡したときは、その `Response` を返します。

### ヘッダーとCookie

`c.header()` や `hono/cookie` の `setCookie()` で設定したヘッダーは、`render()`、`redirect()`、`json()` の応答と、`error()` で出すエラー画面の応答に入ります。ハンドラで例外が起きたときのエラー画面にも、例外の前に設定したヘッダーが入ります。`render()` の `headers` や `json()` の `init` に同じ名前のヘッダーがあれば、そちらを使います。`Set-Cookie` と `Vary` は、両方の値が入ります。

ハンドラが自分で作った `Response` は、そのまま返します。`c.header()` で設定したヘッダーは入りません。

## ブラウザ向けのコード

ハンドラと、ハンドラからしか使われないコードは、ブラウザ向けのコードに含まれません。ブラウザ向けのコードにNodeの組み込みモジュール(`node:fs` など)のimportが残ると、エラーになります。
