#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createProject, defaultTemplate, readVersion } from "./create.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { template: { type: "string", default: defaultTemplate } },
});
const [directory] = positionals;

if (!directory) {
  console.error("Usage: npm create crossbuck <dir> [--template <name>]");
  process.exit(1);
}

const version = readVersion(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

try {
  await createProject({ directory, template: values.template, version });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

console.log(directory + " を作りました。\n\n  cd " + directory + "\n  npm install\n  npm run dev");
