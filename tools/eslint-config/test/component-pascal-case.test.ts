import { RuleTester } from "@typescript-eslint/rule-tester";
import { afterAll, describe, it } from "vitest";
import { componentPascalCase } from "../rules/component-pascal-case.ts";

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: { allowDefaultProject: ["*.ts"] },
      tsconfigRootDir: import.meta.dirname,
    },
  },
});

const react = 'import { Component, createElement, lazy, memo, type ReactNode } from "react";\n';

const notComponent = (name: string) => ({ messageId: "notComponent" as const, data: { name } });

ruleTester.run("component-pascal-case", componentPascalCase, {
  valid: [
    `${react}const Page = () => createElement("p", null, "page");`,
    `${react}const Empty = () => null;`,
    `${react}const Missing = () => undefined;`,
    `${react}const Text = ({ value }: { value: number }) => String(value);`,
    `${react}const Page = () => null; const Memoized = memo(Page);`,
    `${react}const Page = () => null; const Lazy = lazy(async () => ({ default: Page }));`,
    `${react}class ClassPage extends Component { render() { return null; } }`,
    `${react}const Page = () => null; const Other = () => "other"; const Chosen = Math.random() > 0.5 ? Page : Other;`,
    `${react}const Wrapper = ({ Inner }: { Inner: () => ReactNode }) => createElement(Inner);`,
    `export const GET = () => new Response("ok");`,
    `const count = 1;`,
  ],
  invalid: [
    { code: `${react}const Count = 1;`, errors: [notComponent("Count")] },
    { code: `${react}const Options = { a: 1 };`, errors: [notComponent("Options")] },
    { code: `${react}const Log = () => { console.log("log"); };`, errors: [notComponent("Log")] },
    {
      code: `${react}const Page = () => null; const Maybe = Math.random() > 0.5 ? Page : undefined;`,
      errors: [notComponent("Maybe")],
    },
    { code: `${react}const useCount = ({ Count }: { Count: number }) => Count;`, errors: [notComponent("Count")] },
    { code: `const Page = () => null;`, errors: [notComponent("Page")] },
  ],
});
