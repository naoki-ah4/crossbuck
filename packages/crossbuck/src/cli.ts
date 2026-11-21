#!/usr/bin/env node
import { parseArgs } from "node:util"
import { startDevServer } from "./dev.js"

const usage = "使い方: crossbuck <dev|build|start> [--port <番号>]"

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    port: { type: "string", default: "3000" },
  },
})

const [command] = positionals
const port = Number(values.port)

if (command === "dev") {
  await startDevServer({ port })
} else if (command === "build" || command === "start") {
  console.error(`crossbuck ${command} はまだ実装されていません`)
  process.exit(1)
} else {
  console.log(usage)
  process.exit(command ? 1 : 0)
}
