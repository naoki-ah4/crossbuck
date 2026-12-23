import { parseSync, transformWithOxc, type ESTree } from "vite";

/** 型だけに使うimportも、tsconfigのverbatimModuleSyntaxによらず取り除く */
export const stripTypes = (id: string, code: string): ReturnType<typeof transformWithOxc> =>
  transformWithOxc(code, id, { jsx: "preserve", typescript: { onlyRemoveTypeImports: false } });

export const parseProgram = (id: string, code: string): ESTree.Program => {
  const lang = id.endsWith(".tsx") ? "tsx" : id.endsWith(".ts") ? "ts" : "jsx";
  const { program, errors } = parseSync(id, code, { lang });
  const [firstError] = errors;
  if (firstError) {
    throw new Error(`Failed to parse ${id}: ${firstError.message}`);
  }
  return program;
};
