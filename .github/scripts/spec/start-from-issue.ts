import { requiredEnv } from "../shared/env.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

export default async ({ github, context, core }: ScriptArguments): Promise<void> => {
  const issue = Number(requiredEnv("ISSUE_NUMBER"));
  const triggerLabel = requiredEnv("TRIGGER_LABEL");
  await github.rest.issues
    .removeLabel({ ...context.repo, issue_number: issue, name: triggerLabel })
    .catch(() => undefined);
  core.setOutput("issue", issue);
  core.setOutput("branch", `claude/issue-${issue}-${context.runId}`);
  core.setOutput("implement", triggerLabel === requiredEnv("IMPLEMENT_LABEL"));
};
