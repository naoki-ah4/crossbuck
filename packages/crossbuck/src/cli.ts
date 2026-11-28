#!/usr/bin/env node
import { parseArgs } from "node:util";
import { runBuild } from "./build.js";
import { startDevServer } from "./dev.js";

const usage = "Usage: crossbuck <dev|build> [--port <number>]";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    port: { type: "string", default: "3000" },
  },
});

const [command] = positionals;
const port = Number(values.port);

if (command === "dev") {
  await startDevServer({ port });
} else if (command === "build") {
  await runBuild();
} else {
  console.log(usage);
  process.exit(command ? 1 : 0);
}
