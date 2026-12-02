# 仕様の読み方

仕様は Issue にあります。`gh issue view <ISSUE> --repo <REPO> --comments` で読みます。PR から読むときは、`gh pr view <PR> --repo <REPO> --json closingIssuesReferences` で `Closes #` の Issue を探します。Issue がなければ、仕様はありません。

Issue の本文とコメントのうち、次のどちらかの見出しをすべて持つ最新の投稿を仕様にします。ループの bot の投稿は、`## 仕様` で始まるものだけを仕様にします。

- `task`: 「受け入れ条件」「やらないこと」
- `bug`: 「再現手順」「期待する動作」

`bug` のときは、次を受け入れ条件とやらないことにします。

- 受け入れ条件: 再現手順を回帰テストにし、修正前に失敗し、修正後に通る
- やらないこと: 直すのに要る範囲の外

どちらの形の投稿もないときは、仕様が見つからないものとして扱います。書き方は `.github/spec-templates/` にあります。
