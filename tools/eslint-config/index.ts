import eslintComments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint, { type CompatiblePlugin } from "typescript-eslint";
import { componentPascalCase } from "./rules/component-pascal-case.ts";

const crossbuckPluginDefinition = {
  meta: { name: "crossbuck" },
  rules: { "component-pascal-case": componentPascalCase },
};

// ESLint と typescript-eslint でルールの型が合わないので、typescript-eslint と同じ緩い型で渡す
const crossbuckPlugin: CompatiblePlugin = crossbuckPluginDefinition;

const handlerExportNames = "^(GET|HEAD|QUERY|POST|PUT|PATCH|DELETE|OPTIONS|ALL)$";

export default defineConfig(
  globalIgnores(["**/dist/", ".vitest/", ".yomiyasu/"]),
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  eslintComments.recommended,
  {
    plugins: {
      crossbuck: crossbuckPlugin,
    },
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["eslint.config.ts"],
        },
      },
    },
    rules: {
      "crossbuck/component-pascal-case": "error",
      "@eslint-community/eslint-comments/require-description": "error",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "@typescript-eslint/member-ordering": ["error", { default: ["field", "constructor", "method", ["get", "set"]] }],
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: ["variable", "function", "parameter"], format: ["camelCase", "PascalCase"] },
        { selector: "parameter", filter: { regex: "^_$", match: true }, format: null },
        {
          selector: "variable",
          modifiers: ["exported"],
          filter: { regex: handlerExportNames, match: true },
          format: null,
        },
        { selector: "typeLike", format: ["PascalCase"] },
        { selector: ["classProperty", "classMethod", "accessor"], format: ["camelCase"] },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSUnknownKeyword",
          message: "unknown ではなくジェネリクスで受け、実行時に確かめて型を絞ってください",
        },
        { selector: "VariableDeclaration[kind='let']", message: "let ではなく const を使ってください" },
        {
          selector: "CallExpression[callee.property.name='forEach']",
          message: "forEach ではなく map や filter、for of を使ってください",
        },
        {
          selector: "FunctionDeclaration, FunctionExpression:not(MethodDefinition > *, Property > *)",
          message: "function ではなく const とアロー関数で定義してください",
        },
        {
          selector: "CallExpression[callee.property.name='then']",
          message: "then ではなく async/await を使ってください",
        },
      ],
    },
  },
  {
    files: ["packages/*/test/**"],
    rules: {
      "@typescript-eslint/require-await": "off",
    },
  },
);
