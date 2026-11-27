import { expect, test } from "vitest";
import { serveClientFiles } from "../../src/serve-client.js";

type UserApp = { fetch: (request: Request) => Response | Promise<Response>; port: number };

test("利用者のdefault exportのfetch以外のプロパティを引き継ぐ", async () => {
  const userApp: UserApp = { fetch: () => new Response("user"), port: 8080 };
  const served = serveClientFiles(userApp, new URL("../fixtures/basic-app/", import.meta.url));
  expect(served.port).toBe(8080);
  expect(await (await served.fetch(new Request("http://localhost/nope"))).text()).toBe("user");
});
