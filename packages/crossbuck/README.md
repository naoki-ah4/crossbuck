# Crossbuck

普通に書けるReactフレームワーク。RSCなし、暗黙動作なし。

> **状態: 開発中です。** APIは変わる可能性があります。

## 原則

1. コンポーネントはすべて普通のReactコンポーネント
2. 型のためにコードを曲げない
3. 暗黙の動作を最小限にする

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

## インストール

Node.js 24以上が必要です。

```sh
npm create crossbuck@latest my-app
cd my-app
npm install
npm run dev
```

`http://localhost:3000` で最初のページが表示されます。続きは [はじめに](https://github.com/naoki-ah4/crossbuck/blob/main/docs/getting-started.md) を、テンプレートの選び方は [インストール](https://github.com/naoki-ah4/crossbuck/blob/main/docs/installation.md) を読んでください。

### 手動で用意する

```sh
npm install crossbuck hono react react-dom
npm install -D vite typescript @types/react @types/react-dom
```

続きの設定と最初のページの書き方は、[手動で用意する](https://github.com/naoki-ah4/crossbuck/blob/main/docs/installation.md#手動で用意する) にあります。

## ドキュメント

使い方と細かい挙動は [docs](https://github.com/naoki-ah4/crossbuck/blob/main/docs/README.md) にまとめています。

## 名前の由来

crossbuckは、踏切に立っているX字の警標のことです。

`render()` を呼んで描画するやり方や、HTTPメソッドごとにハンドラを書くやり方は、Ruby on Railsから借りました。Railsの線路とReactの道路が交わる場所、という意味で踏切の名前を付けています。

ただし、Railsの「設定より規約」は借りていません。踏切では、警報が鳴り、遮断機が下り、何が起きるかが誰にでも見えます。Crossbuckも同じで、起きることはすべて書いてあります。

## 開発

Node.jsで動かし、Viteを基盤にします。このリポジトリの開発にはpnpmを使います。

## ライセンス

[MIT](https://github.com/naoki-ah4/crossbuck/blob/main/LICENSE)
