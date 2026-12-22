import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import * as v from "valibot";
import { extractTarGz } from "./tar.js";

export const defaultTemplate = "basic-node";
/** create-crossbuck と同じバージョンのタグ `v<version>` のアーカイブ */
export const archiveUrl = (version: string) =>
  "https://codeload.github.com/naoki-ah4/crossbuck/tar.gz/refs/tags/v" + version;
const ignoredLocalEntries = new Set(["node_modules", "dist", ".wrangler"]);

export type CreateOptions = {
  directory: string;
  template: string;
  version: string;
};

export const isLocalTemplate = (template: string) =>
  template.startsWith("./") || template.startsWith("../") || template.startsWith("/");

const dependenciesSchema = v.optional(v.record(v.string(), v.string()));
const packageJsonSchema = v.looseObject({
  version: v.optional(v.string()),
  dependencies: dependenciesSchema,
  devDependencies: dependenciesSchema,
});

export const readVersion = (packageJsonSource: string) => {
  const { version } = v.parse(packageJsonSchema, JSON.parse(packageJsonSource));
  if (version === undefined) throw new Error("version がありません");
  return version;
};

const assertEmptyDirectory = async (directory: string) => {
  const entries = await readdir(directory).catch((error: Error & { code?: string }) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  if (entries.length > 0) throw new Error(directory + " は空のディレクトリではありません");
};

const copyLocalTemplate = async (template: string, directory: string) => {
  await cp(resolve(template), directory, {
    recursive: true,
    filter: (source) => !ignoredLocalEntries.has(basename(source)),
  });
};

const downloadTemplate = async (template: string, directory: string, version: string) => {
  if (!/^[\w.-]+$/.test(template) || template === "." || template === "..") {
    throw new Error("テンプレート名が不正です: " + template);
  }
  const response = await fetch(archiveUrl(version));
  if (!response.ok) {
    throw new Error(
      "v" + version + " のテンプレートの取得に失敗しました: " + response.status + " " + response.statusText,
    );
  }
  const archive = new Uint8Array(await response.arrayBuffer());
  const found = await extractTarGz(archive, "examples/" + template, directory);
  if (!found) throw new Error("テンプレート " + template + " が見つかりません");
};

export const rewritePackageJson = (source: string, name: string, version: string) => {
  const packageJson = v.parse(packageJsonSchema, JSON.parse(source));
  const withVersion = (dependencies: Record<string, string> | undefined) =>
    dependencies && "crossbuck" in dependencies ? { ...dependencies, crossbuck: "^" + version } : dependencies;
  const rewritten = {
    ...packageJson,
    name,
    dependencies: withVersion(packageJson.dependencies),
    devDependencies: withVersion(packageJson.devDependencies),
  };
  return JSON.stringify(rewritten, null, 2) + "\n";
};

/** JSONC のコメントや書式を残すため、`"name"` の値だけを文字列で置き換える */
export const rewriteWranglerConfig = (source: string, name: string) =>
  source.replace(/"name"\s*:\s*"(?:[^"\\]|\\.)*"/, () => '"name": ' + JSON.stringify(name));

const rewriteWranglerConfigIfExists = async (target: string, name: string) => {
  const wranglerConfigPath = resolve(target, "wrangler.jsonc");
  const source = await readFile(wranglerConfigPath, "utf8").catch((error: Error & { code?: string }) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (source !== undefined) await writeFile(wranglerConfigPath, rewriteWranglerConfig(source, name));
};

export const createProject = async ({ directory, template, version }: CreateOptions) => {
  const target = resolve(directory);
  await assertEmptyDirectory(target);
  await mkdir(target, { recursive: true });

  if (isLocalTemplate(template)) await copyLocalTemplate(template, target);
  else await downloadTemplate(template, target, version);

  const packageJsonPath = resolve(target, "package.json");
  const source = await readFile(packageJsonPath, "utf8");
  await writeFile(packageJsonPath, rewritePackageJson(source, basename(target), version));
  await rewriteWranglerConfigIfExists(target, basename(target));
};
