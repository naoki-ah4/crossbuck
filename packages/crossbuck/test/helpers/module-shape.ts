import { parseSync, type ESTree } from "vite";
import { componentsExportName } from "../../src/shared/page-exports.js";

export type ModuleShape = {
  /** import元ごとの、importしたローカル名。副作用だけのimportは空の配列 */
  imports: Record<string, string[]>;
  /** exportした名前（コンポーネントの一覧は除く） */
  exports: string[];
  /** exportしていないトップレベルの宣言の名前 */
  declarations: string[];
  /** ページに登録したコンポーネントの名前。登録がなければundefined */
  components: string[] | undefined;
  syntaxErrors: string[];
};

type Statement = ESTree.Program["body"][number];

const declaredNames = (declaration: ESTree.Declaration | null): string[] => {
  if (declaration?.type === "VariableDeclaration") {
    return declaration.declarations.flatMap((declarator) =>
      declarator.id.type === "Identifier" ? [declarator.id.name] : [],
    );
  }
  if ((declaration?.type === "FunctionDeclaration" || declaration?.type === "ClassDeclaration") && declaration.id) {
    return [declaration.id.name];
  }
  return [];
};

const registeredComponents = (statement: Statement): string[] | undefined => {
  if (statement.type !== "ExportNamedDeclaration" || statement.declaration?.type !== "VariableDeclaration") {
    return undefined;
  }
  const declarator = statement.declaration.declarations.find(
    (candidate) => candidate.id.type === "Identifier" && candidate.id.name === componentsExportName,
  );
  if (declarator?.init?.type !== "ObjectExpression") {
    return undefined;
  }
  return declarator.init.properties.flatMap((property) =>
    property.type === "Property" && property.key.type === "Identifier" ? [property.key.name] : [],
  );
};

const exportedNames = (statement: Statement): string[] => {
  if (statement.type !== "ExportNamedDeclaration") {
    return [];
  }
  const fromSpecifiers = statement.specifiers.map((specifier) =>
    specifier.exported.type === "Identifier" ? specifier.exported.name : String(specifier.exported.value),
  );
  return [...declaredNames(statement.declaration), ...fromSpecifiers].filter((name) => name !== componentsExportName);
};

const sorted = (names: readonly string[]) => names.toSorted();

/** 書き方や並び順に左右されないように、モジュールのimport・export・宣言を名前の集まりにする */
export const moduleShape = (code: string): ModuleShape => {
  const { program, errors } = parseSync("module.tsx", code, { lang: "tsx" });
  const imports = Object.fromEntries(
    program.body.flatMap((statement) =>
      statement.type === "ImportDeclaration"
        ? [[statement.source.value, sorted(statement.specifiers.map((specifier) => specifier.local.name))]]
        : [],
    ),
  );
  const declarations = program.body.flatMap((statement) =>
    statement.type === "VariableDeclaration" ||
    statement.type === "FunctionDeclaration" ||
    statement.type === "ClassDeclaration"
      ? declaredNames(statement)
      : [],
  );
  const components = program.body.map(registeredComponents).find((names) => names !== undefined);
  return {
    imports,
    exports: sorted(program.body.flatMap(exportedNames)),
    declarations: sorted(declarations),
    components: components ? sorted(components) : undefined,
    syntaxErrors: errors.map((error) => error.message),
  };
};

/** 読み込んだページモジュールに登録されているコンポーネントの名前 */
export const registeredComponentNames = (pageModule: Record<string, object>): string[] =>
  sorted(Object.keys(pageModule[componentsExportName] ?? {}));
