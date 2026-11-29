import { requiredEnv } from "../shared/env.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

type StartState = {
  issue: number;
  branch: string;
  round: number;
  fromDefaultBranch: boolean;
};

const loopBranchPattern = /^claude\/issue-(\d+)-\d+$/;

const continueFromPullRequest = async (
  { github, context }: ScriptArguments,
  repository: string,
): Promise<StartState | undefined> => {
  await github.rest.issues
    .removeLabel({
      ...context.repo,
      issue_number: Number(requiredEnv("PR_NUMBER")),
      name: requiredEnv("TRIGGER_LABEL"),
    })
    .catch(() => undefined);
  const branch = requiredEnv("PR_HEAD_REF");
  const issue = loopBranchPattern.exec(branch)?.[1];
  if (issue === undefined || requiredEnv("PR_HEAD_REPOSITORY") !== repository) {
    return undefined;
  }
  return { issue: Number(issue), branch, round: 1, fromDefaultBranch: false };
};

const continueFromDispatch = (): StartState => ({
  issue: Number(requiredEnv("DISPATCH_ISSUE")),
  branch: requiredEnv("DISPATCH_BRANCH"),
  round: Number(requiredEnv("DISPATCH_ROUND")),
  fromDefaultBranch: requiredEnv("DISPATCH_FROM_DEFAULT_BRANCH") === "true",
});

export default async (script: ScriptArguments): Promise<void> => {
  const { context, core } = script;
  const state =
    context.eventName === "pull_request"
      ? await continueFromPullRequest(script, `${context.repo.owner}/${context.repo.repo}`)
      : continueFromDispatch();
  if (state === undefined) {
    core.setFailed("ループが作った PR ではありません");
    return;
  }
  core.setOutput("issue", state.issue);
  core.setOutput("branch", state.branch);
  core.setOutput("round", state.round);
  core.setOutput("from_default_branch", state.fromDefaultBranch);
};
