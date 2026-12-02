import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const envSchema = v.optional(v.record(v.string(), v.any()), {});

const workflowSchema = v.object({
  env: envSchema,
  jobs: v.record(
    v.string(),
    v.object({
      env: envSchema,
      steps: v.optional(
        v.array(
          v.object({
            name: v.optional(v.string()),
            uses: v.optional(v.string()),
            env: envSchema,
            with: v.optional(v.object({ script: v.optional(v.string()) })),
          }),
        ),
        [],
      ),
    }),
  ),
});

const scriptsDirectory = resolve(import.meta.dirname, "..");
const workflowsDirectory = resolve(scriptsDirectory, "../workflows");

const isProvidedByRunner = (name: string) => name.startsWith("GITHUB_") || name.startsWith("RUNNER_");

const importedScriptPaths = (inlineScript: string) =>
  [...inlineScript.matchAll(/\/(?:loop-scripts|\.github\/scripts)\/([\w/.-]+\.ts)/g)].map(([, path]) =>
    join(scriptsDirectory, path ?? ""),
  );

const requiredEnvNames = (file: string, visited = new Set<string>()): string[] => {
  if (visited.has(file)) {
    return [];
  }
  visited.add(file);
  const source = readFileSync(file, "utf8");
  const ownNames = [...source.matchAll(/requiredEnv\("(\w+)"\)/g)].map(([, name]) => name ?? "");
  const importedNames = [...source.matchAll(/from "(\.{1,2}\/[^"]+\.ts)"/g)].flatMap(([, path]) =>
    requiredEnvNames(resolve(dirname(file), path ?? ""), visited),
  );
  return [...ownNames, ...importedNames];
};

const githubScriptSteps = readdirSync(workflowsDirectory)
  .filter((file) => file.endsWith(".yml"))
  .flatMap((file) => {
    const workflow = v.parse(workflowSchema, parse(readFileSync(join(workflowsDirectory, file), "utf8")));
    return Object.entries(workflow.jobs).flatMap(([jobId, job]) =>
      job.steps
        .filter((step) => step.uses?.startsWith("actions/github-script@") === true)
        .map((step) => ({
          label: `${file} / ${jobId} / ${step.name ?? "(名前なし)"}`,
          scriptPaths: importedScriptPaths(step.with?.script ?? ""),
          envNames: new Set(Object.keys({ ...workflow.env, ...job.env, ...step.env })),
        })),
    );
  });

describe("github-script のステップ", () => {
  it("ワークフローから見つかる", () => {
    expect(githubScriptSteps.length).toBeGreaterThan(0);
  });

  it.each(githubScriptSteps)("$label が、読むスクリプトの必須の環境変数を渡している", ({ scriptPaths, envNames }) => {
    for (const scriptPath of scriptPaths) {
      expect(existsSync(scriptPath), scriptPath).toBe(true);
      const missingNames = requiredEnvNames(scriptPath).filter(
        (name) => !envNames.has(name) && !isProvidedByRunner(name),
      );
      expect(missingNames, scriptPath).toEqual([]);
    }
  });
});
