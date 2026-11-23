import { navigate } from "crossbuck/client";
import { error, render, type ErrorHandlerContext, type HandlerContext } from "crossbuck";
import { describe, expect, test, vi } from "vitest";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";

const UserPage = ({ id }: { id: string }) => <h1>user {id}</h1>;

const ErrorPage = ({ status }: { status: number }) => <h1>error {status}</h1>;

const { open, navigationRequests, requests } = createClientTest(
  {
    "/pages/users/[id].tsx": page({
      GET: ({ params }: HandlerContext) =>
        params.id === "missing" ? error(404) : render(UserPage, { id: params.id ?? "" }),
      components: { UserPage },
    }),
    "/errors/error.tsx": page({
      GET: ({ status }: ErrorHandlerContext) => render(ErrorPage, { status }),
      components: { ErrorPage },
    }),
  },
  { error: "/errors/error.tsx" },
);

const heading = () => document.querySelector("h1")?.textContent;

describe("エラー画面", () => {
  test("最初に開いたページがエラー画面でもハイドレートする", async () => {
    await open("/users/missing");
    expect(heading()).toBe("error 404");
  });

  test("遷移した先がerror(404)なら、1回のリクエストでエラー画面を表示し、URLは遷移先にする", async () => {
    await open("/users/1");
    await navigate("/users/missing");
    expect(heading()).toBe("error 404");
    expect(location.pathname).toBe("/users/missing");
    expect(navigationRequests()).toEqual(["/users/missing"]);
  });

  test("エラー画面のモジュールのURLはページとして扱わず、fetchせずにブラウザで開く", async () => {
    await open("/users/1");
    const assign = vi.spyOn(location, "assign").mockImplementation(() => undefined);
    await navigate("/errors/error");
    expect(requests()).toEqual([]);
    expect(assign).toHaveBeenCalledWith("/errors/error");
  });
});
