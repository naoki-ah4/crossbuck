import { requiredEnv } from "../shared/env.ts";
import type { ScriptArguments } from "../shared/script-arguments.ts";

type StartState = {
  issue: number;
  branch: string;
  round: number;
  fromDefaultBranch: boolean;
  reviewSpec: boolean;
  implement: boolean;
};

const loopBranchPattern = /^claude\/issue-(\d+)-\d+$/;

const startFromIssue = (runNumber: number): StartState => {
  const issue = Number(requiredEnv("ISSUE_NUMBER"));
  return {
    issue,
    branch: `claude/issue-${issue}-${runNumber}`,
    round: 1,
    fromDefaultBranch: true,
    reviewSpec: true,
    implement: requiredEnv("TRIGGER_LABEL") === requiredEnv("IMPLEMENT_LABEL"),
  };
};

const continueFromPullRequest = (repository: string): StartState | undefined => {
  const branch = requiredEnv("PR_HEAD_REF");
  const issue = loopBranchPattern.exec(branch)?.[1];
  if (issue === undefined || requiredEnv("PR_HEAD_REPOSITORY") !== repository) {
    return undefined;
  }
  return { issue: Number(issue), branch, round: 1, fromDefaultBranch: false, reviewSpec: false, implement: true };
};

const continueFromDispatch = (): StartState => ({
  issue: Number(requiredEnv("DISPATCH_ISSUE")),
  branch: requiredEnv("DISPATCH_BRANCH"),
  round: Number(requiredEnv("DISPATCH_ROUND")),
  fromDefaultBranch: false,
  reviewSpec: false,
  implement: true,
});

const removeTriggerLabel = async ({ github, context }: ScriptArguments, issueNumber: number) => {
  await github.rest.issues
    .removeLabel({ ...context.repo, issue_number: issueNumber, name: requiredEnv("TRIGGER_LABEL") })
    .catch(() => undefined);
};

const decideStartState = async (script: ScriptArguments): Promise<StartState | undefined> => {
  const { context } = script;
  if (context.eventName === "issues") {
    const state = startFromIssue(context.runNumber);
    await removeTriggerLabel(script, state.issue);
    return state;
  }
  if (context.eventName === "pull_request") {
    await removeTriggerLabel(script, Number(requiredEnv("PR_NUMBER")));
    return continueFromPullRequest(`${context.repo.owner}/${context.repo.repo}`);
  }
  return continueFromDispatch();
};

export default async (script: ScriptArguments): Promise<void> => {
  const { core } = script;
  const state = await decideStartState(script);
  if (state === undefined) {
    core.setFailed("ループが作った PR ではありません");
    return;
  }
  core.setOutput("issue", state.issue);
  core.setOutput("branch", state.branch);
  core.setOutput("round", state.round);
  core.setOutput("from_default_branch", state.fromDefaultBranch);
  core.setOutput("review_spec", state.reviewSpec);
  core.setOutput("implement", state.implement);
};
