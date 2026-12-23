import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { runBuild } from "../../src/build.js";
import { headStylesheetHrefs, modulePreloadHrefs, moduleScriptSources, parseHtml } from "../helpers/html.js";
import { moduleShape } from "../helpers/module-shape.js";
import { readPageData } from "../helpers/page-data.js";
import { importServerEntry, type ServerEntry } from "../helpers/server-entry.js";

const root = fileURLToPath(new URL("../fixtures/basic-app", import.meta.url));

const output: { directory: string; entry: ServerEntry | undefined } = { directory: "", entry: undefined };

beforeAll(async () => {
  output.directory = await mkdtemp(path.join(tmpdir(), "crossbuck-build-"));
  vi.stubEnv("NODE_ENV", "production");
  await runBuild({ root, outDir: output.directory });
  output.entry = await importServerEntry(output.directory);
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await rm(output.directory, { recursive: true, force: true });
});

const request = async (pathname: string, init?: RequestInit) => {
  if (!output.entry) {
    throw new Error("server entry was not built");
  }
  return output.entry.default.fetch(new Request(`http://localhost${pathname}`, init));
};

const clientFile = (url: string) => path.join(output.directory, "client", url);

const clientEntryUrl = async (): Promise<string> => {
  const [entryUrl] = moduleScriptSources(await homeDocument());
  if (!entryUrl) {
    throw new Error("the HTML has no module script");
  }
  return entryUrl;
};

const staticImportUrlsOf = async (url: string): Promise<string[]> =>
  Object.keys(moduleShape(await readFile(clientFile(url), "utf8")).imports).map((specifier) =>
    path.posix.join(path.posix.dirname(url), specifier),
  );

const homeDocument = async () => parseHtml(await (await request("/")).text());

const stylesheetContentsOf = async (pathname: string): Promise<string[]> => {
  const document = parseHtml(await (await request(pathname)).text());
  return Promise.all(headStylesheetHrefs(document).map((href) => readFile(clientFile(href), "utf8")));
};

const clientAssetContents = async () => {
  const assetsDirectory = path.join(output.directory, "client/assets");
  const files = await readdir(assetsDirectory);
  return Promise.all(files.map((file) => readFile(path.join(assetsDirectory, file), "utf8")));
};

describe("crossbuck build", () => {
  test("server/index.jsはdefault exportのfetchでページを描画する", async () => {
    const response = await request("/users/42");
    expect(response.status).toBe(200);
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("user 42");
  });

  test("HTMLはclient.tsの出力だけをmoduleスクリプトとして読み込ませる", async () => {
    const sources = moduleScriptSources(await homeDocument());
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatch(/^\/assets\/client-[\w-]+\.js$/);
  });

  test("HTMLはclient.tsの出力と、それが静的にimportするチャンクをmodulepreloadで先読みさせる", async () => {
    const entryUrl = await clientEntryUrl();
    const importedUrls = await staticImportUrlsOf(entryUrl);
    expect(importedUrls).not.toEqual([]);
    expect(modulePreloadHrefs(await homeDocument()).toSorted()).toEqual([entryUrl, ...importedUrls].toSorted());
  });

  test("HTMLはclient.tsがimportするCSSを<head>で読み込ませる", async () => {
    const styles = headStylesheetHrefs(await homeDocument());
    expect(styles.filter((href) => /^\/assets\/client-[\w-]+\.css$/.test(href))).toHaveLength(1);
  });

  test("HTMLは描画するページと、それが静的にimportするモジュールのCSSを<head>で読み込ませる", async () => {
    const pageStyle = "color:#040506";
    const layoutStyle = "padding:1px";
    const homeStyles = (await stylesheetContentsOf("/")).join("");
    expect(homeStyles).toContain(pageStyle);
    expect(homeStyles).toContain(layoutStyle);
    const userStyles = (await stylesheetContentsOf("/users/42")).join("");
    expect(userStyles).toContain(layoutStyle);
    expect(userStyles).not.toContain(pageStyle);
  });

  test("HTMLが指すファイルはすべてクライアントの出力にある", async () => {
    const document = await homeDocument();
    const referencedUrls = [
      ...moduleScriptSources(document),
      ...modulePreloadHrefs(document),
      ...headStylesheetHrefs(document),
    ];
    expect(referencedUrls).not.toEqual([]);
    expect(referencedUrls.filter((url) => !existsSync(clientFile(url)))).toEqual([]);
  });

  test("manifestを書き出さない", () => {
    expect(existsSync(clientFile(".vite"))).toBe(false);
  });

  test("crossbuckをimportしていないページでも、ハンドラをブラウザ向けのファイルに含めない", async () => {
    const contents = await clientAssetContents();
    expect(contents.some((content) => content.includes("<title>plain</title>"))).toBe(false);
  });

  test("ブラウザ向けのファイルにサーバー専用のコードを含めない", async () => {
    const contents = await clientAssetContents();
    expect(contents).not.toEqual([]);
    expect(contents.some((content) => content.includes("SERVER_ONLY_USERS_MODULE"))).toBe(false);
  });

  test("どのページにも一致しなければ、errorに指定したエラー画面を404で表示する", async () => {
    const response = await request("/nope");
    expect(response.status).toBe(404);
    expect(parseHtml(await response.text()).querySelector("h1")?.textContent).toBe("error 404");
  });

  test("エラー画面のモジュールもブラウザ向けに出力する", async () => {
    const files = await readdir(path.join(output.directory, "client/assets"));
    expect(files.some((file) => /^error-[\w-]+\.js$/.test(file))).toBe(true);
  });

  test("遷移のリクエストにはページデータのJSONを返し、リダイレクトはそのまま返す", async () => {
    const navigation = { headers: { "X-Crossbuck-Navigation": "1" } };
    expect((await readPageData(await request("/users/42", navigation))).component).toBe("UserPage");
    const redirectResponse = await request("/users/me", navigation);
    expect(redirectResponse.status).toBe(303);
    expect(redirectResponse.headers.get("Location")).toBe("/users/1");
  });

  test("クライアントの出力にあるファイルへのGETとHEADには、ファイルを返す", async () => {
    const entryUrl = await clientEntryUrl();
    const getResponse = await request(entryUrl);
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers.get("Content-Type")).toBe("text/javascript; charset=utf-8");
    expect(getResponse.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(await getResponse.text()).toBe(await readFile(clientFile(entryUrl), "utf8"));
    const headResponse = await request(entryUrl, { method: "HEAD" });
    expect(headResponse.status).toBe(200);
    expect(await headResponse.text()).toBe("");
  });

  test("クライアントの出力にないパスや、GETとHEAD以外のメソッドは、利用者のfetchに渡す", async () => {
    expect((await request("/nope")).status).toBe(404);
    expect((await request(await clientEntryUrl(), { method: "POST" })).status).toBe(404);
  });

  test("クライアントの出力の外のファイルは配信しない", async () => {
    expect((await request("/%2e%2e/server/index.js")).status).toBe(404);
  });
});
