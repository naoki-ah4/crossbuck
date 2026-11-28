import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";

const blockSize = 512;

type TarEntry = { path: string; isFile: boolean; body: Uint8Array };

const readString = (buffer: Uint8Array, start: number, length: number) => {
  const field = buffer.subarray(start, start + length);
  const end = field.indexOf(0);
  return Buffer.from(field.subarray(0, end === -1 ? length : end)).toString("utf8");
};

const parseTar = (tar: Uint8Array, offset = 0, longName?: string): TarEntry[] => {
  const header = tar.subarray(offset, offset + blockSize);
  if (header.length < blockSize || header.every((byte) => byte === 0)) return [];

  const size = Number.parseInt(readString(header, 124, 12).trim() || "0", 8);
  const type = String.fromCharCode(header[156] ?? 0);
  const bodyStart = offset + blockSize;
  const body = tar.subarray(bodyStart, bodyStart + size);
  const next = bodyStart + Math.ceil(size / blockSize) * blockSize;

  if (type === "L") return parseTar(tar, next, readString(body, 0, body.length));
  if (type === "x" || type === "g") return parseTar(tar, next);

  const name = longName ?? [readString(header, 345, 155), readString(header, 0, 100)].filter(Boolean).join("/");
  const entry = { path: name.slice(name.indexOf("/") + 1), isFile: type === "0" || type === "\0", body };
  return [entry, ...parseTar(tar, next)];
};

/**
 * tar.gz のうち `prefix` 以下のファイルを `destination` に展開する
 * @param prefix 先頭のディレクトリを除いた、アーカイブ内のパス
 * @returns `prefix` 以下のエントリがあったか
 */
export const extractTarGz = async (archive: Uint8Array, prefix: string, destination: string) => {
  const entries = parseTar(gunzipSync(archive)).filter((entry) => entry.path.startsWith(prefix + "/"));
  for (const entry of entries.filter((candidate) => candidate.isFile)) {
    const target = join(destination, entry.path.slice(prefix.length + 1));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, entry.body);
  }
  return entries.length > 0;
};
