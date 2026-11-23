import { ESLintUtils, type TSESTree } from "@typescript-eslint/utils";
import type { Program, Type, TypeChecker } from "typescript";

const createRule = ESLintUtils.RuleCreator.withoutDocs;

const isPascalCase = (name: string) => /^[A-Z]/.test(name) && name !== name.toUpperCase();

const reactNodeTypes = new WeakMap<Program, Type | undefined>();

const findReactNodeType = (program: Program) => {
  if (reactNodeTypes.has(program)) {
    return reactNodeTypes.get(program);
  }
  const checker = program.getTypeChecker();
  const reactTypes = program
    .getSourceFiles()
    .find((file) => /[\\/]@types[\\/]react[\\/]index\.d\.ts$/.test(file.fileName));
  const reactModule = reactTypes && checker.getSymbolAtLocation(reactTypes);
  const reactNode =
    reactModule && checker.getExportsOfModule(reactModule).find((symbol) => symbol.name === "ReactNode");
  const reactNodeType = reactNode && checker.getDeclaredTypeOfSymbol(reactNode);
  reactNodeTypes.set(program, reactNodeType);
  return reactNodeType;
};

const isComponentType = (checker: TypeChecker, reactNode: Type, type: Type): boolean =>
  type.isUnion()
    ? type.types.every((member) => isComponentType(checker, reactNode, member))
    : type.getConstructSignatures().length > 0 ||
      type.getCallSignatures().some((signature) => checker.isTypeAssignableTo(signature.getReturnType(), reactNode));

export const componentPascalCase = createRule({
  name: "component-pascal-case",
  meta: {
    type: "suggestion",
    messages: {
      notComponent: "PascalCase の名前は React のコンポーネントだけに使ってください: {{name}}",
    },
    schema: [],
  },
  defaultOptions: [],
  create: (context) => {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();
    const reactNode = findReactNodeType(services.program);
    const isComponent = (identifier: TSESTree.Identifier) =>
      reactNode !== undefined && isComponentType(checker, reactNode, services.getTypeAtLocation(identifier));
    const checkDeclaredNames = (node: TSESTree.Node) => {
      const identifiers = context.sourceCode.getDeclaredVariables(node).flatMap((variable) => variable.identifiers);
      for (const identifier of identifiers) {
        if (isPascalCase(identifier.name) && !isComponent(identifier)) {
          context.report({ node: identifier, messageId: "notComponent", data: { name: identifier.name } });
        }
      }
    };
    return {
      VariableDeclarator: checkDeclaredNames,
      FunctionDeclaration: checkDeclaredNames,
      FunctionExpression: checkDeclaredNames,
      ArrowFunctionExpression: checkDeclaredNames,
    };
  },
});
