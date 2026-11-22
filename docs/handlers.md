# ハンドラ

## 書き方

ページファイルから、HTTPメソッドと同じ名前の関数をexportします。

```ts
// pages/users/[id].tsx
import { redirect, render } from "crossbuck"

export const GET = async ({ params }) => render(UserPage, { user: await findUser(params.id) })

export const POST = async ({ request, params }) => {
  await saveUser(params.id, await request.formData())
  return redirect(`/users/${params.id}`)
}
```

使えるメソッドは `GET`、`QUERY`、`POST`、`PUT`、`PATCH`、`DELETE`、`HEAD (実装予定)`、`OPTIONS (実装予定)` です。

### ALL

すべてのメソッドを受けたいときは `ALL` をexportします。メソッドと同じ名前のハンドラがあれば、そちらを優先します。どちらもなければ405です。

### HEAD(実装予定)

`HEAD` をexportできます。exportしていなければ `GET`として扱い、本文を破棄したレスポンスを返します。

### OPTIONS(実装予定)

`OPTIONS` をexportできます。exportしていなければ `ALL` が受けます。`ALL` もなければ、そのページが受けられるメソッドを `Allow` ヘッダーに並べ、204で返します。

## 受け取るもの

ハンドラは `{ request, params }` を受け取ります。

- `request`: Web標準の `Request` です。届いたまま渡され、URLはデコードされません。
- `params`: パスの動的なセグメントの値です。値はデコード済みの文字列です。

## 返せるもの

| 返すもの | 結果 |
|---|---|
| `render(Component, props, options)` | ページを描画します。[rendering.md](./rendering.md) |
| `Response` | そのまま返します |
| `error(status)`(実装予定) | エラー画面を、そのステータスで表示します。[errors.md](./errors.md) |

`Response` を作る補助関数があります。

- `redirect(location, status)`: リダイレクトします。`status` は301、302、303、307、308のどれかで、省略すると303です
- `json(data, init)`: `data` をJSONにした `Response` を返します。`init` には `Response` と同じく `status` や `headers` を渡せます

`Response` を返せるので、ページとAPIに区別はありません。

ハンドラで例外が起きると、そのエラーをログに出し、エラー画面を500で表示します。

## ブラウザ向けのコード

ハンドラと、ハンドラからしか使われないコードは、ブラウザ向けのコードに含まれません。ブラウザ向けのコードにNodeの組み込みモジュール(`node:fs` など)のimportが残ると、エラーになります。
