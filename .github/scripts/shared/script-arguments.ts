import type * as core from "@actions/core";
import type { context, getOctokit } from "@actions/github";

export type ScriptArguments = {
  github: ReturnType<typeof getOctokit>;
  context: typeof context;
  core: typeof core;
};
