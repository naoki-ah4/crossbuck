import { isBuiltin } from "node:module";
import { parseProgram } from "./parse.js";

export const builtinImportError = (id: string, builtinSources: readonly string[]): Error =>
  new Error(`Browser code for ${id} still imports ${builtinSources.join(", ")}. Use these modules only from handlers.`);

export const assertNoBuiltinImports = (id: string, code: string): void => {
  const builtinSources = parseProgram(id, code)
    .body.filter((statement) => statement.type === "ImportDeclaration" && isBuiltin(statement.source.value))
    .map((statement) => (statement.type === "ImportDeclaration" ? statement.source.value : ""));
  if (builtinSources.length > 0) {
    throw builtinImportError(id, builtinSources);
  }
};
