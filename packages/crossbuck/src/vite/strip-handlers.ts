import { type ESTree } from "vite";
import { isHandlerExportName } from "../shared/http-methods.js";
import type { Edit } from "./edits.js";

const isHandlerDeclaration = (declaration: ESTree.Declaration | null): boolean => {
  if (declaration?.type === "FunctionDeclaration") {
    return declaration.id !== null && isHandlerExportName(declaration.id.name);
  }
  if (declaration?.type === "VariableDeclaration") {
    return declaration.declarations.every(
      (declarator) => declarator.id.type === "Identifier" && isHandlerExportName(declarator.id.name),
    );
  }
  return false;
};

const exportedName = (specifier: ESTree.ExportSpecifier): string =>
  specifier.exported.type === "Literal" ? String(specifier.exported.value) : specifier.exported.name;

const findHandlerExportEdit = (statement: ESTree.ExportNamedDeclaration, code: string): Edit | undefined => {
  if (isHandlerDeclaration(statement.declaration)) {
    return { start: statement.start, end: statement.end, text: "" };
  }
  const kept = statement.specifiers.filter((specifier) => !isHandlerExportName(exportedName(specifier)));
  if (kept.length === statement.specifiers.length) {
    return undefined;
  }
  const source = statement.source ? ` from ${code.slice(statement.source.start, statement.source.end)}` : "";
  const text =
    kept.length === 0
      ? ""
      : `export { ${kept.map((specifier) => code.slice(specifier.start, specifier.end)).join(", ")} }${source};`;
  return { start: statement.start, end: statement.end, text };
};

export const findHandlerExportEdits = (program: ESTree.Program, code: string): Edit[] =>
  program.body
    .map((statement) =>
      statement.type === "ExportNamedDeclaration" ? findHandlerExportEdit(statement, code) : undefined,
    )
    .filter((edit) => edit !== undefined);
