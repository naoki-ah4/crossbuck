# ルーティング

## ファイルとパス

ページのパスは `createApp` と `hydrate` の `root` に渡したディレクトリからの相対パスになります。拡張子(`.ts`、`.tsx`、`.js`、`.jsx`)は除き、`index` はそのディレクトリ自体を指します。

| ファイル                   | パス              |
| -------------------------- | ----------------- |
| `pages/index.tsx`          | `/`               |
| `pages/about.tsx`          | `/about`          |
| `pages/users/index.tsx`    | `/users`          |
| `pages/users/[id].tsx`     | `/users/[id]`     |
| `pages/docs/[...slug].tsx` | `/docs/[...slug]` |

パスを持つのは、`pages.tsx` で読み込んだファイルのうち `root` の中にあるものだけです。エラー画面のように `root` の外に置いたファイルは、読み込んでもパスを持ちません。

## 動的なセグメント

### `[id]`

空でない1つのセグメントに一致し、その値が `params` に入ります。

```ts
// pages/users/[id].tsx
import { json, type Handler } from "crossbuck";

export const GET: Handler = ({ params }) => {
  return json({ id: params.id }); // /users/42 なら "42"
};
```

### `[...slug]`

空のセグメントも含めて1つ以上のセグメントに一致し、残りのセグメントを `/` でつないだ文字列が `params` に入ります。`/docs/a//b` なら `"a//b"` です。

```ts
// pages/docs/[...slug].tsx
import { json, type Handler } from "crossbuck";

export const GET: Handler = ({ params }) => {
  return json({ slug: params.slug }); // /docs/guide/routing なら "guide/routing"
};
```

`[...slug]` は最後のセグメントにしか書けません。`pages/[...slug]/edit.tsx` のように途中に書くと、エラーになります。

### 使えない名前

`*` を含むセグメントと、`:` で始まるセグメントは、エラーになります。

## 優先順位

リクエストのパスに複数のページが一致するときは、ページのパスを左から1セグメントずつ比べ、最初に違う位置で次の順に優先します。

1. 静的なセグメント(`new`)
2. `[id]`
3. `[...slug]`

| ページ                      | `/users/new` | `/users/42` | `/users/42/posts` |
| --------------------------- | :----------: | :---------: | :---------------: |
| `pages/users/new.tsx`       |      ✅      |             |                   |
| `pages/users/[id].tsx`      |              |     ✅      |                   |
| `pages/users/[...slug].tsx` |              |             |        ✅         |

### パスが同じページ

パスが同じページが2つあると、優先順位で決められないため、エラーになります。パラメーターの名前は比べません。

- `pages/about.tsx` と `pages/about/index.tsx`(どちらも `/about`)
- `pages/users/[id].tsx` と `pages/users/[userId].tsx`(どちらも `/users/[ ]`)

## リクエストのパスの扱い

末尾の `/` は無視します。`/users/` は `/users` と同じです。

`/` で分けたセグメントごとにデコードしてから、ページのパスと比べます。`params` にもデコードした値が入ります。`/users/john%20doe` なら `params.id` は `"john doe"` です。パーセントエンコードが壊れている部分は、デコードせずにそのまま比べます。
