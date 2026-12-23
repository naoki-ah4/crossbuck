# 遷移

`crossbuck/client` の `<Link>` と `navigate()` は、ページを読み直さずに遷移します。

```tsx
import { Link } from "crossbuck/client";

<Link href="/users/1">ユーザー1</Link>;
```

## Link

| Prop   | 型       | 必須 |
| ------ | -------- | :--: |
| `href` | `string` |  ✅  |

ほかに、`<a>` と同じpropsを受け取ります。`onClick` で `event.preventDefault()` すると、遷移しません。

次のときは、普通の `<a>` と同じくブラウザが処理します。

- 左クリック以外か、Ctrl、Command、Shift、Altを押しながらのクリック
- `target` が `_self` 以外か、`download` がある
- 別のオリジンへのリンク
- 今と同じURLで、ハッシュだけを変えるリンク

## navigate()

```ts
import { navigate } from "crossbuck/client";

await navigate("/users/1");
await navigate("/login", { replace: true });
```

| 引数              | 型        | 必須 | デフォルト |
| ----------------- | --------- | :--: | ---------- |
| `url`             | `string`  |  ✅  |            |
| `options.replace` | `boolean` |      | `false`    |

`replace` を `true` にすると、履歴を積まずに今のエントリーを置き換えます。

## その他

### 遷移のリクエスト

遷移のリクエストには、`X-Crossbuck-Navigation` ヘッダーが付きます。

### 遷移先がページでないとき

遷移先のパスに一致するページがなければ、そのURLをブラウザで開きます。

遷移先のハンドラが `render()` 以外のHTMLを返したときは、そのHTMLを表示します。HTMLでもないときは、そのURLをブラウザで開き直します。このとき、`GET` は2回呼ばれます。

### スクロール

遷移すると、ページの一番上を表示します。URLにハッシュ(`/guide#install` など)があれば、そのハッシュと同じidの要素を表示します。同じidの要素がなければ、ページの一番上を表示します。リダイレクトしても、リダイレクト先のURLにハッシュがなければ、元のハッシュを残します。

戻る・進むでは、そのページを離れたときの位置に戻します。

### 遷移に失敗したとき

`<Link>`、`navigate()`、戻る・進むで、遷移先の取得やページのモジュールの読み込みに失敗したときは、遷移先のURLをブラウザで開き直します。

遷移先のページやレイアウトの描画で例外が起きたときは、ページを読み直します。サーバーで描画し直すので、例外が起きればエラー画面を500で表示します([errors.md](./errors.md))。このとき、`GET` は2回呼ばれます。
