import path from "node:path";
import picomatch from "picomatch";

export type PageMatcher = (moduleId: string) => boolean;

export const toPosixPath = (filePath: string): string => filePath.split(path.sep).join(path.posix.sep);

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
  const resolved = path.posix.join(toPosixPath(base), body.startsWith("/") ? `.${body}` : body);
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
  const withDotPrefix = (relativePath: string) =>
    relativePath.startsWith("./") || relativePath.startsWith("../") ? relativePath : `./${relativePath}`;
  return (pageFile) => {
    const filePath = toFilePath(pageFile);
    if (isRelative) {
      return withDotPrefix(toPosixPath(path.relative(path.dirname(file), filePath)));
    }
    const fromRoot = toPosixPath(path.relative(root, filePath));
    return fromRoot.startsWith("./") || fromRoot.startsWith("../") ? fromRoot : `/${fromRoot}`;
  };
};
