import { afterEach, describe, expect, test, vi } from "vitest";
import { json, redirect, type HandlerContext, type HttpMethod } from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";

const echoHandler =
  (name: HttpMethod) =>
  async ({ request }: HandlerContext) =>
    json({ handler: name, method: request.method, body: await request.text() }, { headers: { "X-Handler": name } });

const request = createTestApp({
  "/pages/all-methods.tsx": page({
    GET: echoHandler("GET"),
    HEAD: echoHandler("HEAD"),
    QUERY: echoHandler("QUERY"),
    POST: echoHandler("POST"),
    PUT: echoHandler("PUT"),
    PATCH: echoHandler("PATCH"),
    DELETE: echoHandler("DELETE"),
    OPTIONS: echoHandler("OPTIONS"),
  }),
  "/pages/get-only.tsx": page({ GET: echoHandler("GET") }),
  "/pages/post-only.tsx": page({ POST: echoHandler("POST") }),
  "/pages/all-only.tsx": page({
    ALL: async ({ request }: HandlerContext) => json({ handler: "ALL", method: request.method }),
  }),
  "/pages/get-and-all.tsx": page({
    GET: echoHandler("GET"),
    ALL: async ({ request }: HandlerContext) => json({ handler: "ALL", method: request.method }),
  }),
  "/pages/old.tsx": page({ GET: () => redirect("/new") }),
  "/pages/moved.tsx": page({ GET: () => redirect("/new", 301) }),
  "/pages/json/object.tsx": page({ GET: () => json({ name: "crossbuck", tags: ["react"] }) }),
  "/pages/json/with-init.tsx": page({
    GET: () => json({ error: "invalid" }, { status: 422, headers: { "X-Custom": "yes" } }),
  }),
  "/pages/json/array.tsx": page({ GET: () => json([1, 2, 3]) }),
  "/pages/json/string.tsx": page({ GET: () => json("text") }),
  "/pages/json/null.tsx": page({ GET: () => json(null) }),
  "/pages/raw.tsx": page({
    GET: () => new Response("raw", { headers: { "Content-Type": "text/plain", "X-Custom": "yes" } }),
  }),
  "/pages/status/[code].tsx": page({
    GET: ({ params }: HandlerContext) => new Response(null, { status: Number(params.code) }),
  }),
  "/pages/throws.tsx": page({
    GET: () => {
      throw new Error("handler failed");
    },
  }),
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ハンドラの呼び分け", () => {
  test.each(["GET", "HEAD", "QUERY", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const)(
    "%s のリクエストは同じ名前のハンドラが受ける",
    async (method) => {
      const response = await request("/all-methods", { method });
      expect(response.headers.get("X-Handler")).toBe(method);
    },
  );

  test("QUERYのリクエストはGETではなくQUERYのハンドラがボディごと受け取る", async () => {
    const body = JSON.stringify({ keyword: "crossbuck", limit: 10 });
    const response = await request("/all-methods", {
      method: "QUERY",
      headers: { "Content-Type": "application/json" },
      body,
    });
    expect(await response.json()).toEqual({ handler: "QUERY", method: "QUERY", body });
  });
});

describe("ALL", () => {
  test.each(["GET", "QUERY", "POST", "DELETE", "OPTIONS"])(
    "%s のリクエストは、ALLだけのページならALLが受ける",
    async (method) => {
      expect(await (await request("/all-only", { method })).json()).toEqual({ handler: "ALL", method });
    },
  );

  test("メソッドと同じ名前のハンドラがあれば、ALLより優先する", async () => {
    expect(await (await request("/get-and-all")).json()).toMatchObject({ handler: "GET" });
    expect(await (await request("/get-and-all", { method: "POST" })).json()).toEqual({
      handler: "ALL",
      method: "POST",
    });
  });
});

describe("ハンドラが返したResponse", () => {
  test("ステータス、ヘッダー、本文をそのまま返す", async () => {
    const response = await request("/raw");
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Custom")).toBe("yes");
    expect(await response.text()).toBe("raw");
  });

  test.each([400, 404, 500, 503])("ハンドラが返した %d をそのまま返す", async (status) => {
    expect((await request(`/status/${status}`)).status).toBe(status);
  });

  test("redirect()はステータスを省略すると303を返す", async () => {
    const response = await request("/old");
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/new");
  });

  test("redirect()はステータスを指定すればそれを返す", async () => {
    const response = await request("/moved");
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/new");
  });

  test("json()はJSONの本文とContent-Type: application/jsonを200で返す", async () => {
    const response = await request("/json/object");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(await response.text()).toBe('{"name":"crossbuck","tags":["react"]}');
  });

  test("json()は第2引数のstatusとheadersを使う", async () => {
    const response = await request("/json/with-init");
    expect(response.status).toBe(422);
    expect(response.headers.get("X-Custom")).toBe("yes");
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(await response.json()).toEqual({ error: "invalid" });
  });

  test.each([
    ["/json/array", "[1,2,3]"],
    ["/json/string", '"text"'],
    ["/json/null", "null"],
  ])("json()はオブジェクト以外もJSONにする: %s", async (path, body) => {
    expect(await (await request(path)).text()).toBe(body);
  });
});

describe("Crossbuckが返すエラー", () => {
  test("ページがなければ404", async () => {
    expect((await request("/nope")).status).toBe(404);
  });

  test.each(["QUERY", "POST", "DELETE"])("ハンドラのない %s は405", async (method) => {
    expect((await request("/get-only", { method })).status).toBe(405);
  });

  test("405には、そのページが受けられるメソッドをAllowに並べる", async () => {
    expect((await request("/get-only", { method: "POST" })).headers.get("Allow")).toBe("GET, HEAD, OPTIONS");
    expect((await request("/post-only")).headers.get("Allow")).toBe("POST, OPTIONS");
  });

  test("ハンドラが例外を投げたら500を返し、エラーをログに出す", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request("/throws");
    expect(response.status).toBe(500);
    expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: "handler failed" }));
  });
});

describe("HEADのフォールバック", () => {
  test("HEADのハンドラがなければGETが受け、ステータスとヘッダーだけを返す", async () => {
    const response = await request("/get-only", { method: "HEAD" });
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Handler")).toBe("GET");
    expect(await response.text()).toBe("");
  });

  test("GETもなければALLが受ける", async () => {
    const response = await request("/all-only", { method: "HEAD" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });
});

describe("OPTIONSの自動の応答", () => {
  test.each([
    ["/get-only", "GET, HEAD, OPTIONS"],
    ["/post-only", "POST, OPTIONS"],
  ])("ALLもなければ、%s は204で、受けられるメソッドをAllowに並べる", async (path, allow) => {
    const response = await request(path, { method: "OPTIONS" });
    expect(response.status).toBe(204);
    expect(response.headers.get("Allow")).toBe(allow);
  });
});
