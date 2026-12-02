import { requiredEnv } from "../shared/env.ts";
import { removeHtmlComments, trustedAssociations } from "../shared/posts.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

const requiredHeadingsByKind = {
  task: ["受け入れ条件", "やらないこと"],
  bug: ["再現手順", "期待する動作"],
};

type SpecKind = keyof typeof requiredHeadingsByKind;

const specKinds: SpecKind[] = ["task", "bug"];

const hasHeading = (text: string, heading: string) => new RegExp(`^#{1,6}\\s*${heading}\\s*$`, "m").test(text);

const specKindOf = (text: string): SpecKind | undefined =>
  specKinds.find((kind) => requiredHeadingsByKind[kind].every((heading) => hasHeading(text, heading)));

export default async ({ github, context, core }: ScriptArguments): Promise<void> => {
  const issueNumber = Number(requiredEnv("ISSUE"));
  const query = { ...context.repo, issue_number: issueNumber };
  const { data: issue } = await github.rest.issues.get(query);
  const comments = await github.paginate(github.rest.issues.listComments, { ...query, per_page: 100 });

  const loopBotLogin = requiredEnv("LOOP_BOT_LOGIN");
  const spec = [issue, ...comments]
    .filter((post) => trustedAssociations.has(post.author_association ?? "") || post.user?.login === loopBotLogin)
    .map((post) => removeHtmlComments(post.body))
    .reverse()
    .find((text) => specKindOf(text) !== undefined);

  if (spec === undefined) {
    const templates = `https://github.com/${context.repo.owner}/${context.repo.repo}/tree/${requiredEnv("DEFAULT_BRANCH")}/.github/spec-templates`;
    await github.rest.issues.createComment({
      ...query,
      body: `仕様が見つからないので止めました。[テンプレート](${templates}) の形でコメントしてから、もう一度ラベルを付けてください。`,
    });
    core.setFailed("仕様が見つかりません");
    return;
  }
  core.setOutput("kind", specKindOf(spec));
  core.setOutput("body", spec);
};
