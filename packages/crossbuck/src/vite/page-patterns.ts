import { Visitor, type ESTree } from "vite";
import { parseProgram } from "./parse.js";

const unsupportedOptions = new Set(["base", "exhaustive", "caseSensitive"]);

const isImportMetaGlob = (callee: ESTree.Expression): boolean =>
  callee.type === "MemberExpression" &&
  !callee.computed &&
  callee.object.type === "MetaProperty" &&
  callee.object.meta.name === "import" &&
  callee.object.property.name === "meta" &&
  callee.property.type === "Identifier" &&
  callee.property.name === "glob";

const stringLiteralValue = (node: ESTree.Node | undefined, file: string): string => {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  throw new Error(`import.meta.glob in ${file} must be given string literals`);
};

const literalPatterns = (argument: ESTree.Argument | undefined, file: string): string[] =>
  argument?.type === "ArrayExpression"
    ? argument.elements.map((element) => stringLiteralValue(element ?? undefined, file))
    : [stringLiteralValue(argument, file)];

const assertSupportedOptions = (argument: ESTree.Argument | undefined, file: string): void => {
  if (argument?.type !== "ObjectExpression") {
    return;
  }
  const unsupported = argument.properties.flatMap((property) =>
    property.type === "Property" && property.key.type === "Identifier" && unsupportedOptions.has(property.key.name)
      ? [property.key.name]
      : [],
  );
  if (unsupported.length > 0) {
    throw new Error(
      `import.meta.glob in ${file} uses options Crossbuck does not support yet: ${unsupported.join(", ")}`,
    );
  }
};

/** pagesのファイルに書いたimport.meta.globのパターンを、書かれたまますべて取り出す */
export const readPagePatterns = (code: string, file: string): string[] => {
  const program = parseProgram(file, code);
  const patterns: string[] = [];
  new Visitor({
    CallExpression: (node) => {
      if (isImportMetaGlob(node.callee)) {
        const [patternArgument, optionsArgument] = node.arguments;
        assertSupportedOptions(optionsArgument, file);
        patterns.push(...literalPatterns(patternArgument, file));
      }
    },
  }).visit(program);
  if (patterns.length === 0) {
    throw new Error(`${file} does not call import.meta.glob`);
  }
  return patterns;
};
