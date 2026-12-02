import { requiredEnv } from "../shared/env.ts";
import { removeHtmlComments, trustedAssociations } from "../shared/posts.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

export default async ({ github, context, core }: ScriptArguments): Promise<void> => {
  const issueNumber = Number(requiredEnv("ISSUE_NUMBER"));
  const query = { ...context.repo, issue_number: issueNumber };
  await github.rest.issues.removeLabel({ ...query, name: requiredEnv("TRIGGER_LABEL") }).catch(() => undefined);

  const { data: issue } = await github.rest.issues.get(query);
  const comments = await github.paginate(github.rest.issues.listComments, { ...query, per_page: 100 });
  const posts = [issue, ...comments]
    .filter((post) => trustedAssociations.has(post.author_association ?? ""))
    .map((post) => removeHtmlComments(post.body))
    .filter((text) => text !== "");

  core.setOutput("issue", issueNumber);
  core.setOutput("posts", posts.map((text, index) => `--- 投稿 ${index + 1} ---\n${text}`).join("\n\n"));
};
