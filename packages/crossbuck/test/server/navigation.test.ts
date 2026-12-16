import { createElement, type ReactNode } from "react";
import { describe, expect, test } from "vitest";
import { redirect, render, type HandlerContext } from "crossbuck";
import { createTestApp, page } from "../helpers/app.js";

const MainLayout = ({ children }: { children: ReactNode }) => createElement("main", null, children);
const UserPage = ({ id }: { id: string }) => createElement("p", null, id);

const request = createTestApp({
  "/pages/users/[id].tsx": page({
    GET: ({ params }: HandlerContext) =>
      params.id === "me"
        ? redirect("/users/1")
        : render(UserPage, { id: params.id ?? "" }, { layout: MainLayout, status: 202 }),
    components: { UserPage, MainLayout },
  }),
  "/pages/raw.tsx": page({
    GET: () => new Response("raw body", { status: 418, headers: { "Content-Type": "text/plain", "X-Custom": "yes" } }),
  }),
});

const navigationHeaders = { "X-Crossbuck-Navigation": "1" };

describe("遷移のリクエスト", () => {
  test("render()の結果をページデータのJSONで返す", async () => {
    const response = await request("/users/42", { headers: navigationHeaders });
    expect(response.status).toBe(202);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("X-Crossbuck-Navigation")).toBe("1");
    expect(response.headers.get("Vary")).toBe("X-Crossbuck-Navigation");
    expect(await response.json()).toEqual({
      page: "/pages/users/[id].tsx",
      component: "UserPage",
      layout: "MainLayout",
      props: { id: "42" },
      documentProps: {},
    });
  });

  test("リダイレクトはそのまま返し、遷移の印は付けない", async () => {
    const response = await request("/users/me", { headers: navigationHeaders });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/users/1");
    expect(response.headers.has("X-Crossbuck-Navigation")).toBe(false);
  });

  test("ハンドラが返したResponseは、本文とヘッダーごとそのまま返し、遷移の印は付けない", async () => {
    const response = await request("/raw", { headers: navigationHeaders });
    expect(response.status).toBe(418);
    expect(response.headers.get("Content-Type")).toBe("text/plain");
    expect(response.headers.get("X-Custom")).toBe("yes");
    expect(response.headers.has("X-Crossbuck-Navigation")).toBe(false);
    expect(await response.text()).toBe("raw body");
  });
});
