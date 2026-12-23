import { componentsExportName } from "../shared/page-exports.js";
import { assertNoBuiltinImports } from "./builtin-imports.js";
import { applyEdits } from "./edits.js";
import { parseProgram } from "./parse.js";
import { findReferencedTopLevelNames, removeOrphans } from "./remove-orphans.js";
import { collectRenderedComponentNames } from "./rendered-components.js";
import { findHandlerExportEdits } from "./strip-handlers.js";

const componentsExport = (names: ReadonlySet<string>): string =>
  names.size === 0 ? "" : `\nexport const ${componentsExportName} = { ${[...names].join(", ")} };\n`;

export const transformPageModule = (id: string, code: string, environment: "server" | "client"): string => {
  const program = parseProgram(id, code);
  const exportedComponents = componentsExport(new Set(collectRenderedComponentNames(program)));
  if (environment === "server") {
    return code + exportedComponents;
  }
  const withoutHandlers = applyEdits(code, findHandlerExportEdits(program, code)) + exportedComponents;
  const clientCode = removeOrphans(id, withoutHandlers, findReferencedTopLevelNames(program));
  assertNoBuiltinImports(id, clientCode);
  return clientCode;
};
