import { requiredEnv } from "../shared/env.ts";
import { loopBotLogin } from "../shared/posts.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

export default async ({ github, context, core }: ScriptArguments): Promise<void> => {
  const comments = await github.paginate(github.rest.issues.listComments, {
    ...context.repo,
    issue_number: Number(requiredEnv("ISSUE")),
    per_page: 100,
  });
  const specReview = comments.findLast(
    (comment) => comment.user?.login === loopBotLogin && comment.body?.startsWith("## 仕様レビュー"),
  );
  core.setOutput("text", specReview?.body?.split("### 軽い指摘")[1]?.trim() ?? "");
};
