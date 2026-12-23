import { readFileSync } from "node:fs";

export const size = (path: string) => readFileSync(path).length;
export const label = "label";
