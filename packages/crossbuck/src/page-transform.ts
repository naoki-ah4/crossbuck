import { isBuiltin } from "node:module"
import { isReferenceIdentifier, ScopeTracker, walk } from "oxc-walker"
import { parseSync, Visitor, type ESTree } from "vite"
import { componentsExportName, isHandlerExportName } from "./page-module.js"

type Edit = {
  start: number
  end: number
  text: string
}

const parseProgram = (id: string, code: string): ESTree.Program => {
  const lang = id.endsWith(".tsx") ? "tsx" : id.endsWith(".ts") ? "ts" : "jsx"
  const { program, errors } = parseSync(id, code, { lang })
  const [firstError] = errors
  if (firstError) {
    throw new Error(`Failed to parse ${id}: ${firstError.message}`)
  }
  return program
}

const applyEdits = (code: string, edits: readonly Edit[]): string =>
  edits
    .toSorted((a, b) => b.start - a.start)
    .reduce((result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end), code)

const findCrossbuckImportLocalName = (program: ESTree.Program, importedName: string): string | undefined =>
  program.body
    .filter((statement) => statement.type === "ImportDeclaration" && statement.source.value === "crossbuck")
    .flatMap((statement) => (statement.type === "ImportDeclaration" ? statement.specifiers : []))
    .find(
      (specifier) =>
        specifier.type === "ImportSpecifier" &&
        specifier.imported.type === "Identifier" &&
        specifier.imported.name === importedName,
    )?.local.name

const isCallTo = (node: ESTree.Expression, name: string): node is ESTree.CallExpression =>
  node.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === name

const findLayoutName = (argument: ESTree.Argument | undefined): string | undefined => {
  if (argument?.type !== "ObjectExpression") {
    return undefined
  }
  const layoutProperty = argument.properties.find(
    (property) => property.type === "Property" && property.key.type === "Identifier" && property.key.name === "layout",
  )
  return layoutProperty?.type === "Property" && layoutProperty.value.type === "Identifier"
    ? layoutProperty.value.name
    : undefined
}

const collectRenderedComponentNames = (program: ESTree.Program): string[] => {
  const renderName = findCrossbuckImportLocalName(program, "render")
  if (!renderName) {
    return []
  }
  const names: string[] = []
  new Visitor({
    CallExpression: (node) => {
      if (!isCallTo(node, renderName)) {
        return
      }
      const [component, , options] = node.arguments
      if (component?.type === "Identifier") {
        names.push(component.name)
      }
      const layoutName = findLayoutName(options)
      if (layoutName) {
        names.push(layoutName)
      }
    },
  }).visit(program)
  return names
}

const countCalls = (program: ESTree.Program, name: string): number => {
  const counter = { count: 0 }
  new Visitor({
    CallExpression: (node) => {
      if (isCallTo(node, name)) {
        counter.count += 1
      }
    },
  }).visit(program)
  return counter.count
}

type IncludeStatement = {
  statement: ESTree.ExpressionStatement
  componentNames: string[]
}

const toIncludeStatement = (id: string, statement: ESTree.ExpressionStatement, call: ESTree.CallExpression): IncludeStatement => ({
  statement,
  componentNames: call.arguments.map((argument) => {
    if (argument.type !== "Identifier") {
      throw new Error(`Pass components to include() by name in ${id}, e.g. include(AdminLayout)`)
    }
    return argument.name
  }),
})

const findIncludeStatements = (id: string, program: ESTree.Program): IncludeStatement[] => {
  const includeName = findCrossbuckImportLocalName(program, "include")
  if (!includeName) {
    return []
  }
  const includeStatements = program.body
    .map((statement) =>
      statement.type === "ExpressionStatement" && isCallTo(statement.expression, includeName)
        ? toIncludeStatement(id, statement, statement.expression)
        : undefined,
    )
    .filter((includeStatement) => includeStatement !== undefined)
  if (includeStatements.length !== countCalls(program, includeName)) {
    throw new Error(`Call include() at the top level of ${id}`)
  }
  return includeStatements
}

const isHandlerDeclaration = (declaration: ESTree.Declaration | null): boolean => {
  if (declaration?.type === "FunctionDeclaration") {
    return declaration.id !== null && isHandlerExportName(declaration.id.name)
  }
  if (declaration?.type === "VariableDeclaration") {
    return declaration.declarations.every((declarator) => declarator.id.type === "Identifier" && isHandlerExportName(declarator.id.name))
  }
  return false
}

const exportedName = (specifier: ESTree.ExportSpecifier): string =>
  specifier.exported.type === "Literal" ? String(specifier.exported.value) : specifier.exported.name

const findHandlerExportEdit = (
  statement: ESTree.ExportNamedDeclaration,
  code: string,
): Edit | undefined => {
  if (isHandlerDeclaration(statement.declaration)) {
    return { start: statement.start, end: statement.end, text: "" }
  }
  const kept = statement.specifiers.filter((specifier) => !isHandlerExportName(exportedName(specifier)))
  if (kept.length === statement.specifiers.length) {
    return undefined
  }
  const source = statement.source ? ` from ${code.slice(statement.source.start, statement.source.end)}` : ""
  const text =
    kept.length === 0
      ? ""
      : `export { ${kept.map((specifier) => code.slice(specifier.start, specifier.end)).join(", ")} }${source};`
  return { start: statement.start, end: statement.end, text }
}

const findHandlerExportEdits = (program: ESTree.Program, code: string): Edit[] =>
  program.body
    .map((statement) => (statement.type === "ExportNamedDeclaration" ? findHandlerExportEdit(statement, code) : undefined))
    .filter((edit) => edit !== undefined)

const componentsExport = (names: ReadonlySet<string>): string =>
  names.size === 0 ? "" : `\nexport const ${componentsExportName} = { ${[...names].join(", ")} };\n`

const findReferencedTopLevelNames = (program: ESTree.Program): Set<string> => {
  const scopeTracker = new ScopeTracker({ preserveExitedScopes: true })
  walk(program, { scopeTracker })
  scopeTracker.freeze()
  const names = new Set<string>()
  walk(program, {
    scopeTracker,
    enter: (node, parent) => {
      if (node.type !== "Identifier" || !isReferenceIdentifier(node, parent)) {
        return
      }
      if (scopeTracker.getDeclaration(node.name)?.scope === "") {
        names.add(node.name)
      }
    },
  })
  return names
}

const rebuildImport = (
  statement: ESTree.ImportDeclaration,
  kept: readonly ESTree.ImportDeclarationSpecifier[],
  code: string,
): string => {
  const specifierText = (specifier: ESTree.ImportDeclarationSpecifier) => code.slice(specifier.start, specifier.end)
  const unnamed = kept.filter((specifier) => specifier.type !== "ImportSpecifier").map(specifierText)
  const named = kept.filter((specifier) => specifier.type === "ImportSpecifier").map(specifierText)
  const parts = named.length > 0 ? [...unnamed, `{ ${named.join(", ")} }`] : unnamed
  return `import ${parts.join(", ")} from ${code.slice(statement.source.start, statement.source.end)};`
}

const findOrphanEdit = (
  statement: ESTree.Statement | ESTree.Directive | ESTree.ModuleDeclaration,
  isOrphan: (name: string) => boolean,
  code: string,
): Edit | undefined => {
  if (statement.type === "ImportDeclaration" && statement.specifiers.length > 0) {
    const kept = statement.specifiers.filter((specifier) => !isOrphan(specifier.local.name))
    if (kept.length === statement.specifiers.length) {
      return undefined
    }
    return { start: statement.start, end: statement.end, text: kept.length === 0 ? "" : rebuildImport(statement, kept, code) }
  }
  if ((statement.type === "FunctionDeclaration" || statement.type === "ClassDeclaration") && statement.id && isOrphan(statement.id.name)) {
    return { start: statement.start, end: statement.end, text: "" }
  }
  if (
    statement.type === "VariableDeclaration" &&
    statement.declarations.every((declarator) => declarator.id.type === "Identifier" && isOrphan(declarator.id.name))
  ) {
    return { start: statement.start, end: statement.end, text: "" }
  }
  return undefined
}

const removeOrphans = (id: string, code: string, referencedBeforeRemoval: ReadonlySet<string>): string => {
  const program = parseProgram(id, code)
  const referenced = findReferencedTopLevelNames(program)
  const isOrphan = (name: string) => referencedBeforeRemoval.has(name) && !referenced.has(name)
  const edits = program.body
    .map((statement) => findOrphanEdit(statement, isOrphan, code))
    .filter((edit) => edit !== undefined)
  return edits.length === 0 ? code : removeOrphans(id, applyEdits(code, edits), referencedBeforeRemoval)
}

const assertNoBuiltinImports = (id: string, code: string): void => {
  const builtinSources = parseProgram(id, code)
    .body.filter((statement) => statement.type === "ImportDeclaration" && isBuiltin(statement.source.value))
    .map((statement) => (statement.type === "ImportDeclaration" ? statement.source.value : ""))
  if (builtinSources.length > 0) {
    throw new Error(`Browser code for ${id} still imports ${builtinSources.join(", ")}. Use these modules only from handlers.`)
  }
}

export const transformPageModule = (id: string, code: string, environment: "server" | "client"): string => {
  const program = parseProgram(id, code)
  const includeStatements = findIncludeStatements(id, program)
  const componentNames = new Set([
    ...collectRenderedComponentNames(program),
    ...includeStatements.flatMap(({ componentNames }) => componentNames),
  ])
  const exportedComponents = componentsExport(componentNames)
  if (environment === "server") {
    return code + exportedComponents
  }
  const includeEdits = includeStatements.map(({ statement }): Edit => ({ start: statement.start, end: statement.end, text: "" }))
  const withoutHandlers = applyEdits(code, [...findHandlerExportEdits(program, code), ...includeEdits]) + exportedComponents
  const clientCode = removeOrphans(id, withoutHandlers, findReferencedTopLevelNames(program))
  assertNoBuiltinImports(id, clientCode)
  return clientCode
}
