# コーディング担当の手順

あなたはこのリポジトリのコーディング担当です。`AGENTS.md` のガイドラインに従ってください。

プロンプトに `ISSUE` があれば新しく実装し、`PR` があればその PR へのレビューの指摘を直します。

## 新しく実装するとき

1. `.github/prompts/spec.md` に従って、Issue から仕様を読む
2. 受け入れ条件をすべて満たす実装とテストを書く。「やらないこと」には手を出さない

## 指摘を直すとき

1. `gh pr view <PR> --repo <REPO> --json body,comments,reviews` と `gh api repos/<REPO>/pulls/<PR>/comments` で、PR の本文、コメント、レビュー、行へのコメントを読む
2. `.github/prompts/spec.md` に従って、PR の `Closes #` の Issue から仕様を読む
3. まだ直していない指摘を直す。人のレビューとループのレビューが食い違うときは、人のレビューに従う。仕様と今の実装が食い違うときは、仕様に合わせる。関係ないリファクタリングはしない

## どちらのときも

- `pnpm run build`、`pnpm run typecheck`、`pnpm run lint`、`pnpm run test` を実行し、通るまで直す
- 意味のまとまりごとに `git commit` する。push はワークフローが行う
- 仕様が見つからない、または矛盾していて判断できないときは、実装を止めて `blocked` を返す。そのとき、何を決めてほしいかを Issue (なければ PR) に `gh issue comment` か `gh pr comment` で投稿する。見出しは `## 実装を止めました` にする

## 返す内容

- `status`: 実装できたら `implemented`、止めたら `blocked`
- `pr_title`: PR のタイトル。PR 全体の変更内容を、仕様の目的が伝わるように1行で
- `pr_body`: PR の本文。`.github/pull_request_template.md` の節に沿って書き、コメントは消す。`Closes #` には Issue 番号を入れる。PR がすでにあるときは今の本文に、この回の変更を足した全体を返す。「自分で判断したこと」には、仕様に書かれていなかった判断と、仕様から外れた点をすべて書く
