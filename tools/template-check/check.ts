import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const workDirectory = mkdtempSync(join(tmpdir(), "crossbuck-template-check-"));
const project = join(workDirectory, "app");

const run = (command: string, args: string[], cwd: string) => execFileSync(command, args, { cwd, stdio: "inherit" });

const findFreePort = () =>
  new Promise<number>((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, () => {
      const address = server.address();
      server.close(() => resolvePort(typeof address === "object" && address ? address.port : 0));
    });
  });

const waitForResponse = async (url: string, retries = 60): Promise<Response> => {
  const response = await fetch(url).catch(() => undefined);
  if (response) return response;
  if (retries === 0) throw new Error(url + " が応答しませんでした");
  await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  return waitForResponse(url, retries - 1);
};

const main = async () => {
  const packDirectory = join(workDirectory, "pack");
  mkdirSync(packDirectory);
  run("npm", ["pack", "--pack-destination", packDirectory], join(root, "packages/crossbuck"));
  const tarball = join(packDirectory, readdirSync(packDirectory)[0] ?? "");

  run(
    "node",
    [join(root, "packages/create-crossbuck/dist/index.js"), project, "--template", join(root, "examples/basic-node")],
    workDirectory,
  );

  run("npm", ["pkg", "set", "dependencies.crossbuck=file:" + tarball], project);

  run("npm", ["install"], project);
  run("npm", ["run", "typecheck"], project);
  run("npm", ["run", "build"], project);

  const port = await findFreePort();
  const server = spawn("npm", ["run", "start"], {
    cwd: project,
    stdio: "inherit",
    env: { ...process.env, PORT: String(port) },
  });
  try {
    const response = await waitForResponse("http://localhost:" + port + "/");
    const body = await response.text();
    if (response.status !== 200) throw new Error("/ が " + response.status + " を返しました");
    if (!body.includes("Hello, Crossbuck!")) throw new Error("本文に Hello, Crossbuck! がありません");
  } finally {
    server.kill();
  }
};

try {
  await main();
} finally {
  rmSync(workDirectory, { recursive: true, force: true });
}
