#!/usr/bin/env node

const [name] = process.argv.slice(2);

if (!name) {
  console.log("Usage: pnpm create crossbuck <project-name>");
  process.exit(1);
}

console.error(`create-crossbuck is not implemented yet (tried to create ${name})`);
process.exit(1);
