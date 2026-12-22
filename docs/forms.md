# フォーム

フォームは、ブラウザの `<form>` でそのまま送信します。専用のコンポーネントはありません。

```tsx
// pages/contact.tsx
import { redirect, render, type Handler } from "crossbuck";

type ContactPageProps = { email: string; error?: string };

export const GET: Handler = () => render(ContactPage, { email: "" });

export const POST: Handler = async ({ request }) => {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  if (!email.includes("@")) {
    return render(ContactPage, { email, error: "メールアドレスの形で入力してください" }, { status: 422 });
  }
  return redirect("/");
};

const ContactPage = ({ email, error }: ContactPageProps) => (
  <form method="post">
    <label>
      メールアドレス <input name="email" defaultValue={email} />
    </label>
    {error && <p role="alert">{error}</p>}
    <button type="submit">送信</button>
  </form>
);
```

1. `<form method="post">` は、`action` を省略すると今のURLに送信し、同じファイルの `POST` が受けます
2. 入力に誤りがあれば、入力された値とエラーを `render()` に渡し、同じページを422で表示します
3. 成功したら `redirect()` を返します。ステータスは303なので、ブラウザは移った先を `GET` で開きます。その画面を再読み込みしても、フォームは再送信されません

送信すると、ブラウザはページを読み直します。レイアウトの状態は残りません。JavaScriptが動く前でも送信できます。

`<form>` の `method` に書けるのは `get` と `post` です。`PUT` や `DELETE` のハンドラは、`fetch()` で呼びます。
