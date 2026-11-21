#!/usr/bin/env node

const COMMANDS = ["dev", "build", "start"] as const

const [command] = process.argv.slice(2)

if (!command || !(COMMANDS as readonly string[]).includes(command)) {
  console.log(`使い方: crossbuck <${COMMANDS.join("|")}>`)
  process.exit(command ? 1 : 0)
}

console.error(`crossbuck ${command} はまだ実装されていません`)
process.exit(1)
