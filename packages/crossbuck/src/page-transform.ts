import { isBuiltin } from "node:module";
import type * as ESTree from "@oxc-project/types";
import { parseSync, Visitor } from "oxc-parser";
import { isReferenceIdentifier, ScopeTracker, walk } from "oxc-walker";
import { componentsExportName, isHandlerExportName } from "./page-module.js";

type Edit = {
  start: number;
  end: number;
  text: string;
};

const parseProgram = (id: string, code: string): ESTree.Program => {
  const lang = id.endsWith(".tsx") ? "tsx" : id.endsWith(".ts") ? "ts" : "jsx";
  const { program, errors } = parseSync(id, code, { lang });
  const [firstError] = errors;
  if (firstError) {
    throw new Error(`Failed to parse ${id}: ${firstError.message}`);
  }
  return program;
};

const applyEdits = (code: string, edits: readonly Edit[]): string =>
  edits
    .toSorted((a, b) => b.start - a.start)
    .reduce((result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end), code);

const findCrossbuckImportLocalName = (program: ESTree.Program, importedName: string): string | undefined =>
  program.body
    .filter((statement) => statement.type === "ImportDeclaration" && statement.source.value === "crossbuck")
    .flatMap((statement) => (statement.type === "ImportDeclaration" ? statement.specifiers : []))
    .find(
      (specifier) =>
        specifier.type === "ImportSpecifier" &&
        specifier.imported.type === "Identifier" &&
        specifier.imported.name === importedName,
    )?.local.name;

const isCallTo = (node: ESTree.Expression, name: string): node is ESTree.CallExpression =>
  node.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === name;

const findLayoutName = (argument: ESTree.Argument | undefined): string | undefined => {
  if (argument?.type !== "ObjectExpression") {
    return undefined;
  }
  const layoutProperty = argument.properties.find(
    (property) => property.type === "Property" && property.key.type === "Identifier" && property.key.name === "layout",
  );
  return layoutProperty?.type === "Property" && layoutProperty.value.type === "Identifier"
    ? layoutProperty.value.name
    : undefined;
};

const collectRenderedComponentNames = (program: ESTree.Program): string[] => {
  const renderName = findCrossbuckImportLocalName(program, "render");
  if (!renderName) {
    return [];
  }
  const names: string[] = [];
  new Visitor({
    CallExpression: (node) => {
      if (!isCallTo(node, renderName)) {
        return;
      }
      const [component, , options] = node.arguments;
      if (component?.type === "Identifier") {
        names.push(component.name);
      }
      const layoutName = findLayoutName(options);
      if (layoutName) {
        names.push(layoutName);
      }
    },
  }).visit(program);
  return names;
};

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

const findHandlerExportEdits = (program: ESTree.Program, code: string): Edit[] =>
  program.body
    .map((statement) =>
      statement.type === "ExportNamedDeclaration" ? findHandlerExportEdit(statement, code) : undefined,
    )
    .filter((edit) => edit !== undefined);

const componentsExport = (names: ReadonlySet<string>): string =>
  names.size === 0 ? "" : `\nexport const ${componentsExportName} = { ${[...names].join(", ")} };\n`;

const jsxElementReferenceName = (name: ESTree.JSXElementName): string | undefined => {
  if (name.type === "JSXIdentifier") {
    return /^[a-z]/.test(name.name) ? undefined : name.name;
  }
  if (name.type === "JSXMemberExpression") {
    return jsxElementReferenceName(name.object);
  }
  return undefined;
};

const referencedName = (node: ESTree.Node, parent: ESTree.Node | null): string | undefined => {
  if (node.type === "Identifier") {
    return isReferenceIdentifier(node, parent) ? node.name : undefined;
  }
  return node.type === "JSXOpeningElement" ? jsxElementReferenceName(node.name) : undefined;
};

const findReferencedTopLevelNames = (program: ESTree.Program): Set<string> => {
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

const isTypeOnlySpecifier = (specifier: ESTree.ImportDeclarationSpecifier): boolean =>
  specifier.type === "ImportSpecifier" && specifier.importKind === "type";

const findTypeOnlyImportEdit = (statement: ESTree.ImportDeclaration, code: string): Edit | undefined => {
  if (statement.importKind === "type") {
    return { start: statement.start, end: statement.end, text: "" };
  }
  const kept = statement.specifiers.filter((specifier) => !isTypeOnlySpecifier(specifier));
  if (kept.length === statement.specifiers.length) {
    return undefined;
  }
  return {
    start: statement.start,
    end: statement.end,
    text: kept.length === 0 ? "" : rebuildImport(statement, kept, code),
  };
};

const removeTypeOnlyImports = (id: string, code: string): string => {
  const edits = parseProgram(id, code)
    .body.map((statement) =>
      statement.type === "ImportDeclaration" ? findTypeOnlyImportEdit(statement, code) : undefined,
    )
    .filter((edit) => edit !== undefined);
  return applyEdits(code, edits);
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

const removeOrphans = (id: string, code: string, referencedBeforeRemoval: ReadonlySet<string>): string => {
  const program = parseProgram(id, code);
  const referenced = findReferencedTopLevelNames(program);
  const isOrphan = (name: string) => referencedBeforeRemoval.has(name) && !referenced.has(name);
  const edits = program.body
    .map((statement) => findOrphanEdit(statement, isOrphan, code))
    .filter((edit) => edit !== undefined);
  return edits.length === 0 ? code : removeOrphans(id, applyEdits(code, edits), referencedBeforeRemoval);
};

const assertNoBuiltinImports = (id: string, code: string): void => {
  const builtinSources = parseProgram(id, code)
    .body.filter((statement) => statement.type === "ImportDeclaration" && isBuiltin(statement.source.value))
    .map((statement) => (statement.type === "ImportDeclaration" ? statement.source.value : ""));
  if (builtinSources.length > 0) {
    throw new Error(
      `Browser code for ${id} still imports ${builtinSources.join(", ")}. Use these modules only from handlers.`,
    );
  }
};

export const transformPageModule = (id: string, code: string, environment: "server" | "client"): string => {
  if (environment === "server") {
    return code + componentsExport(new Set(collectRenderedComponentNames(parseProgram(id, code))));
  }
  const valueCode = removeTypeOnlyImports(id, code);
  const program = parseProgram(id, valueCode);
  const exportedComponents = componentsExport(new Set(collectRenderedComponentNames(program)));
  const withoutHandlers = applyEdits(valueCode, findHandlerExportEdits(program, valueCode)) + exportedComponents;
  const clientCode = removeOrphans(id, withoutHandlers, findReferencedTopLevelNames(program));
  assertNoBuiltinImports(id, clientCode);
  return clientCode;
};
