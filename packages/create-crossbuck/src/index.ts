#!/usr/bin/env node

const [name] = process.argv.slice(2)

if (!name) {
  console.log("使い方: pnpm create crossbuck <プロジェクト名>")
  process.exit(1)
}

console.error(`${name} を作ろうとしましたが、create-crossbuck はまだ実装されていません`)
process.exit(1)
