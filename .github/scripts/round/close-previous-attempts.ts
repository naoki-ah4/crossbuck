import { requiredEnv } from "../shared/env.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

export default async ({ github, context }: ScriptArguments): Promise<void> => {
  const branch = requiredEnv("BRANCH");
  const issueBranchPrefix = `claude/issue-${requiredEnv("ISSUE")}-`;
  const openPulls = await github.paginate(github.rest.pulls.list, { ...context.repo, state: "open", per_page: 100 });
  const previousAttempts = openPulls.filter(
    (pull) => pull.head.ref.startsWith(issueBranchPrefix) && pull.head.ref !== branch,
  );
  for (const pull of previousAttempts) {
    await github.rest.issues.createComment({
      ...context.repo,
      issue_number: pull.number,
      body: `Issue から新しく始め直したので閉じます（\`${branch}\`）。`,
    });
    await github.rest.pulls.update({ ...context.repo, pull_number: pull.number, state: "closed" });
  }
};
