# レンダリング

## render()

```ts
render(Component, props, { layout, status, headers })
```

- `Component`: 描画するコンポーネント
- `props`: コンポーネントに渡す値
- `layout`: 包むレイアウト。省略するとレイアウトなし
- `status`: レスポンスのステータス。省略すると200
- `headers`: レスポンスに付けるヘッダー。`Content-Type` を指定しなければ `text/html; charset=utf-8`

`render()` はハンドラから返します。サーバーでHTMLを生成し、ブラウザでハイドレートします。

## レイアウト

レイアウトは `children` を受け取るただのコンポーネントです。

```tsx
// layouts/main.tsx
export const MainLayout = ({ children }) => (
  <main>
    <nav>...</nav>
    {children}
  </main>
)
```

```ts
// pages/users/[id].tsx
import { MainLayout } from "../../layouts/main"

export const GET = () => render(UserPage, props, { layout: MainLayout })
```

## include()

`render()` のコンポーネントと `layout` は、名前で直接書きます。変数や関数を通して渡すときは、渡すものをページファイルのトップレベルで `include()` に名前で並べます。

```tsx
import { include, render } from "crossbuck"
import { AdminLayout, MainLayout } from "../layouts"

include(AdminLayout, MainLayout)

export const GET = ({ request }) => render(UserPage, props, { layout: chooseLayout(request) })
```

`include()` は、ビルド時に読む宣言です。実行時には何もしません。トップレベル以外で呼んだり、名前以外を渡したりすると、ビルドがエラーになります。

`render()` に渡したものが、名前で直接書いたものにも `include()` に並べたものにもなければ、エラーになります。

## 状態が残るもの、リセットされるもの

`<Link>` でページを移ったとき([navigation.md](./navigation.md))、状態は次のように扱います。

- レイアウト: 移る前と後で同じレイアウトなら、再マウントせず、状態を保ちます。違うレイアウトなら作り直します
- ページのコンポーネント: 同じコンポーネントでも、URL(パスとクエリ文字列)が変われば再マウントし、状態をリセットします
