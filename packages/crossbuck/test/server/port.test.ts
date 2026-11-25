import { describe, expect, test } from "vitest";
import { resolvePort } from "../../src/resolve-port.js";

describe("resolvePort", () => {
  test("引数、環境変数PORT、3000の順に決める", () => {
    expect(resolvePort(["--port", "4000"], { PORT: "5000" })).toBe(4000);
    expect(resolvePort([], { PORT: "5000" })).toBe(5000);
    expect(resolvePort([], {})).toBe(3000);
  });

  test("空文字のPORTは指定なしとして扱う", () => {
    expect(resolvePort([], { PORT: "" })).toBe(3000);
  });

  test("ポートとして不正な値はエラーにする", () => {
    expect(() => resolvePort(["--port", "abc"], {})).toThrow("Invalid port: abc");
    expect(() => resolvePort([], { PORT: "70000" })).toThrow("Invalid port: 70000");
  });
});
