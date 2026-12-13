import type { Plugin } from "vite";
import { describe, expect, test } from "vitest";
import { assertCrossbuckPlugin, crossbuck } from "../../src/vite-plugin.js";
import { errorMessageOf } from "../helpers/errors.js";

const otherPlugin: Plugin = { name: "other" };

describe("crossbuck()が入っているかの確認", () => {
  test("入っていなければ、vite.config.tsへの書き方を示すエラーにする", async () => {
    const message = await errorMessageOf(() => assertCrossbuckPlugin({ plugins: [otherPlugin] }));
    expect(message).toContain("vite.config.ts");
    expect(message).toContain("crossbuck(");
  });

  test("入っていれば何もしない", () => {
    expect(() =>
      assertCrossbuckPlugin({
        plugins: [otherPlugin, crossbuck({ pages: "./pages.tsx", server: "./server.ts", client: "./client.ts" })],
      }),
    ).not.toThrow();
  });
});
