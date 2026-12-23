import { Visitor, type ESTree } from "vite";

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

export const collectRenderedComponentNames = (program: ESTree.Program): string[] => {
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
