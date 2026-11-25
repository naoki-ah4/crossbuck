import { parseArgs } from "node:util";

const defaultPort = 3000;

/** 引数 --port、環境変数 PORT、3000 の順にポートを決める */
export const resolvePort = (args: readonly string[], env: Record<string, string | undefined>): number => {
  const { values } = parseArgs({ args: [...args], options: { port: { type: "string" } } });
  const given = values.port || env.PORT || defaultPort;
  const port = Number(given);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port: ${given}`);
  }
  return port;
};
