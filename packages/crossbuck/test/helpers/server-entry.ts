import path from "node:path";
import { pathToFileURL } from "node:url";
import { findExport, functionOf } from "../../src/page-module.js";

type FetchHandler = (request: Request) => Response | Promise<Response>;

export type ServerEntry = {
  default: { fetch: FetchHandler };
};

const toServerEntry = <M>(module: M): ServerEntry => {
  const fetch = findExport(
    findExport(module, "default", (exported) => exported),
    "fetch",
    functionOf<FetchHandler>(),
  );
  if (!fetch) {
    throw new Error("the server entry does not export default.fetch");
  }
  return { default: { fetch } };
};

export const importServerEntry = async (outDir: string): Promise<ServerEntry> =>
  toServerEntry(await import(pathToFileURL(path.join(outDir, "server/index.js")).href));
