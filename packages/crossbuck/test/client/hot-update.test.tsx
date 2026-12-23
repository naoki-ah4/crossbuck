import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { redirect, render } from "crossbuck";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";

const MessagePage = ({ message }: { message: string }) => {
  const [count, setCount] = useState(0);
  return (
    <section>
      <h1>{message}</h1>
      <button type="button" onClick={() => setCount(count + 1)}>
        {count}
      </button>
    </section>
  );
};

const server = { message: "v1", redirects: false };

const { open, navigationRequests } = createClientTest({
  "/pages/message.tsx": page({
    GET: () => (server.redirects ? redirect("/other") : render(MessagePage, { message: server.message })),
    components: { MessagePage },
  }),
  "/pages/other.tsx": page({
    GET: () => render(MessagePage, { message: "other" }),
    components: { MessagePage },
  }),
});

const text = (selector: string) => document.querySelector(selector)?.textContent;

const notifyHotUpdate = () => window.dispatchEvent(new Event("crossbuck:hot-update"));

afterEach(() => {
  server.message = "v1";
  server.redirects = false;
});

describe("devでブラウザのコードが差し替わったあと", () => {
  test("コンポーネントの状態を残したまま、ハンドラが返す新しいpropsで描画する", async () => {
    await open("/message");
    document.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(text("button")).toBe("1"));
    server.message = "v2";
    notifyHotUpdate();
    await vi.waitFor(() => expect(text("h1")).toBe("v2"));
    expect(text("button")).toBe("1");
    expect(navigationRequests()).toEqual(["/message"]);
  });

  test("ハンドラが別のページを返すようになったら、ページを読み直す", async () => {
    await open("/message");
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    server.redirects = true;
    notifyHotUpdate();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(text("h1")).toBe("v1");
  });
});
