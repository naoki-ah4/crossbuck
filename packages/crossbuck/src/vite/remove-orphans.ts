import { isReferenceIdentifier, ScopeTracker, walk } from "oxc-walker";
import { type ESTree } from "vite";
import { type Edit, applyEdits } from "./edits.js";
import { parseProgram } from "./parse.js";

const jsxObjectName = (object: ESTree.JSXMemberExpressionObject): string | undefined => {
  if (object.type === "JSXMemberExpression") {
    return jsxObjectName(object.object);
  }
  return object.type === "JSXIdentifier" ? object.name : undefined;
};

const jsxElementReferenceName = (name: ESTree.JSXElementName): string | undefined => {
  if (name.type === "JSXMemberExpression") {
    return jsxObjectName(name.object);
  }
  return name.type === "JSXIdentifier" && !/^[a-z]/.test(name.name) ? name.name : undefined;
};

const referencedName = (node: ESTree.Node, parent: ESTree.Node | null): string | undefined => {
  if (node.type === "Identifier") {
    return isReferenceIdentifier(node, parent) ? node.name : undefined;
  }
  return node.type === "JSXOpeningElement" ? jsxElementReferenceName(node.name) : undefined;
};

export const findReferencedTopLevelNames = (program: ESTree.Program): Set<string> => {
  const scopeTracker = new ScopeTracker({ preserveExitedScopes: true });
  walk(program, { scopeTracker });
  scopeTracker.freeze();
  const names = new Set<string>();
  walk(program, {
    scopeTracker,
    enter: (node, parent) => {
      const name = referencedName(node, parent);
      if (name && scopeTracker.getDeclaration(name)?.scope === "") {
        names.add(name);
      }
    },
  });
  return names;
};

const rebuildImport = (
  statement: ESTree.ImportDeclaration,
  kept: readonly ESTree.ImportDeclarationSpecifier[],
  code: string,
): string => {
  const specifierText = (specifier: ESTree.ImportDeclarationSpecifier) => code.slice(specifier.start, specifier.end);
  const unnamed = kept.filter((specifier) => specifier.type !== "ImportSpecifier").map(specifierText);
  const named = kept.filter((specifier) => specifier.type === "ImportSpecifier").map(specifierText);
  const parts = named.length > 0 ? [...unnamed, `{ ${named.join(", ")} }`] : unnamed;
  return `import ${parts.join(", ")} from ${code.slice(statement.source.start, statement.source.end)};`;
};

const findOrphanEdit = (
  statement: ESTree.Statement | ESTree.Directive | ESTree.ModuleDeclaration,
  isOrphan: (name: string) => boolean,
  code: string,
): Edit | undefined => {
  if (statement.type === "ImportDeclaration" && statement.specifiers.length > 0) {
    const kept = statement.specifiers.filter((specifier) => !isOrphan(specifier.local.name));
    if (kept.length === statement.specifiers.length) {
      return undefined;
    }
    return {
      start: statement.start,
      end: statement.end,
      text: kept.length === 0 ? "" : rebuildImport(statement, kept, code),
    };
  }
  if (
    (statement.type === "FunctionDeclaration" || statement.type === "ClassDeclaration") &&
    statement.id &&
    isOrphan(statement.id.name)
  ) {
    return { start: statement.start, end: statement.end, text: "" };
  }
  if (
    statement.type === "VariableDeclaration" &&
    statement.declarations.every((declarator) => declarator.id.type === "Identifier" && isOrphan(declarator.id.name))
  ) {
    return { start: statement.start, end: statement.end, text: "" };
  }
  return undefined;
};

export const removeOrphans = (id: string, code: string, referencedBeforeRemoval: ReadonlySet<string>): string => {
  const program = parseProgram(id, code);
  const referenced = findReferencedTopLevelNames(program);
  const isOrphan = (name: string) => referencedBeforeRemoval.has(name) && !referenced.has(name);
  const edits = program.body
    .map((statement) => findOrphanEdit(statement, isOrphan, code))
    .filter((edit) => edit !== undefined);
  return edits.length === 0 ? code : removeOrphans(id, applyEdits(code, edits), referencedBeforeRemoval);
};
