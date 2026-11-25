import { expect, test } from "vitest";
import { serveClientFiles } from "../../src/serve-client.js";

test("利用者のdefault exportのfetch以外のプロパティを引き継ぐ", async () => {
  const served = serveClientFiles(
    { fetch: () => new Response("user"), port: 8080 },
    new URL("../fixtures/basic-app/", import.meta.url),
  );
  expect(served.port).toBe(8080);
  expect(await (await served.fetch(new Request("http://localhost/nope"))).text()).toBe("user");
});
