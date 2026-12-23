import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const workDirectory = mkdtempSync(join(tmpdir(), "crossbuck-template-check-"));
const project = join(workDirectory, "app");

const run = (command: string, args: string[], cwd: string) => execFileSync(command, args, { cwd, stdio: "inherit" });

const runAndReadOutput = (command: string, args: string[], cwd: string) => {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", stdio: ["inherit", "pipe", "pipe"] });
  const output = result.stdout + result.stderr;
  process.stdout.write(output);
  if (result.status !== 0) throw new Error(command + " " + args.join(" ") + " が失敗しました");
  return output;
};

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

  const workersProject = join(workDirectory, "workers-app");
  run(
    "node",
    [
      join(root, "packages/create-crossbuck/dist/index.js"),
      workersProject,
      "--template",
      join(root, "examples/basic-cloudflare-workers"),
    ],
    workDirectory,
  );
  run("npm", ["pkg", "set", "dependencies.crossbuck=file:" + tarball], workersProject);
  run("npm", ["install"], workersProject);
  run("npm", ["run", "typecheck"], workersProject);
  run("npm", ["run", "build"], workersProject);
  const isNamedWorkersApp = <T>(config: T): boolean =>
    typeof config === "object" && config !== null && "name" in config && config.name === "workers-app";
  if (!isNamedWorkersApp(JSON.parse(readFileSync(join(workersProject, "dist/server/wrangler.json"), "utf8")))) {
    throw new Error("Workers 名がプロジェクト名と異なります");
  }

  const workersPort = await findFreePort();
  const worker = spawn(
    process.execPath,
    [join(workersProject, "node_modules/wrangler/bin/wrangler.js"), "dev", "--port", String(workersPort)],
    { cwd: workersProject, stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  try {
    const base = `http://localhost:${workersPort}`;
    const response = await waitForResponse(base + "/");
    const body = await response.text();
    if (response.status !== 200 || !body.includes("Hello, Crossbuck!")) {
      throw new Error("Workers がページを返しませんでした");
    }
    const asset = body.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
    if (!asset) throw new Error("HTML にクライアントのスクリプトがありません");
    const assetResponse = await fetch(base + asset);
    if (
      assetResponse.status !== 200 ||
      (await assetResponse.text()) !== readFileSync(join(workersProject, "dist/client", asset), "utf8")
    ) {
      throw new Error("Workers がクライアントのファイルを返しませんでした");
    }
  } finally {
    worker.kill();
  }

  const playgroundProject = join(workDirectory, "playground-app");
  run(
    "node",
    [
      join(root, "packages/create-crossbuck/dist/index.js"),
      playgroundProject,
      "--template",
      join(root, "examples/playground"),
    ],
    workDirectory,
  );
  run("npm", ["pkg", "set", "dependencies.crossbuck=file:" + tarball], playgroundProject);
  run("npm", ["install"], playgroundProject);
  run("npm", ["run", "typecheck"], playgroundProject);
  if (runAndReadOutput("npm", ["run", "build"], playgroundProject).includes("Failed to load tsconfig")) {
    throw new Error("playground のビルドで tsconfig を読めませんでした");
  }
};

try {
  await main();
} finally {
  rmSync(workDirectory, { recursive: true, force: true });
}
