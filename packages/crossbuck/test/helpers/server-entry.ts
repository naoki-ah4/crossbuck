import path from "node:path";
import { pathToFileURL } from "node:url";
import * as v from "valibot";

type FetchHandler = (request: Request) => Response | Promise<Response>;

const serverEntrySchema = v.object({
  default: v.object({
    fetch: v.custom<FetchHandler>((value) => typeof value === "function"),
  }),
});

export type ServerEntry = v.InferOutput<typeof serverEntrySchema>;

export const importServerEntry = async (outDir: string): Promise<ServerEntry> =>
  v.parse(serverEntrySchema, await import(pathToFileURL(path.join(outDir, "server/index.js")).href));
