#!/usr/bin/env node

const commands = ["dev", "build", "start"]

const [command] = process.argv.slice(2)

if (!command || !commands.includes(command)) {
  console.log(`使い方: crossbuck <${commands.join("|")}>`)
  process.exit(command ? 1 : 0)
}

console.error(`crossbuck ${command} はまだ実装されていません`)
process.exit(1)
