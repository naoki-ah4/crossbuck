import path from "node:path";
import picomatch from "picomatch";
import { parseSync, Visitor, type ESTree } from "vite";

export type PageMatcher = (moduleId: string) => boolean;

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
  const { program, errors } = parseSync(file, code, { lang: /\.[jt]sx$/.test(file) ? "tsx" : "ts" });
  const [firstError] = errors;
  if (firstError) {
    throw new Error(`Failed to parse ${file}: ${firstError.message}`);
  }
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

const resolvePattern = (pattern: string, root: string, file: string): string => {
  const negated = pattern.startsWith("!");
  const body = negated ? pattern.slice(1) : pattern;
  const base = body.startsWith("/")
    ? root
    : body.startsWith("./") || body.startsWith("../")
      ? path.dirname(file)
      : undefined;
  if (base === undefined) {
    throw new Error(`Patterns of import.meta.glob in ${file} must start with /, ./ or ../: ${pattern}`);
  }
  const resolved = path.posix.join(base.split(path.sep).join(path.posix.sep), body.startsWith("/") ? `.${body}` : body);
  return negated ? `!${resolved}` : resolved;
};

const toFilePath = (moduleId: string): string => moduleId.split("?")[0] ?? moduleId;

/** Viteのimport.meta.globと同じ規則で、モジュールがpagesのglobの行き先かを判定する */
export const createPageMatcher = (patterns: readonly string[], root: string, file: string): PageMatcher => {
  const resolved = patterns.map((pattern) => resolvePattern(pattern, root, file));
  const affirmed = resolved.filter((pattern) => !pattern.startsWith("!"));
  const negated = resolved.filter((pattern) => pattern.startsWith("!")).map((pattern) => pattern.slice(1));
  const options = { noextglob: true, dot: false, nocase: false, ignore: ["**/node_modules/**"] };
  const matchesAffirmed = picomatch(affirmed, options);
  const matchesNegated = negated.length > 0 ? picomatch(negated, options) : () => false;
  return (moduleId) => {
    const filePath = toFilePath(moduleId);
    return matchesAffirmed(filePath) && !matchesNegated(filePath);
  };
};

export type PageKeyResolver = (file: string) => string;

/** Viteのimport.meta.globと同じ規則で、ページのファイルからglobのキーを作る */
export const createPageKeyResolver = (patterns: readonly string[], root: string, file: string): PageKeyResolver => {
  const isRelative = patterns.every((pattern) => pattern.startsWith(".") || pattern.startsWith("!"));
  const toPosix = (filePath: string) => filePath.split(path.sep).join(path.posix.sep);
  const withDotPrefix = (relativePath: string) =>
    relativePath.startsWith("./") || relativePath.startsWith("../") ? relativePath : `./${relativePath}`;
  return (pageFile) => {
    const filePath = toFilePath(pageFile);
    if (isRelative) {
      return withDotPrefix(toPosix(path.relative(path.dirname(file), filePath)));
    }
    const fromRoot = toPosix(path.relative(root, filePath));
    return fromRoot.startsWith("./") || fromRoot.startsWith("../") ? fromRoot : `/${fromRoot}`;
  };
};
