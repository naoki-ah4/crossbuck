import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { redirect, render } from "crossbuck";
import { navigate } from "crossbuck/client";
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

const heldResponses: { releases: (() => void)[] | undefined } = { releases: undefined };

/** 以降のハンドラの応答を止め、届いた順に並べたreleaseで1つずつ返す */
const holdResponses = () => {
  const releases: (() => void)[] = [];
  heldResponses.releases = releases;
  return releases;
};

const waitWhileHeld = () =>
  new Promise<void>((resolve) => {
    if (heldResponses.releases) {
      heldResponses.releases.push(resolve);
    } else {
      resolve();
    }
  });

const { open, navigationRequests } = createClientTest({
  "/pages/message.tsx": page({
    GET: async () => {
      const { message, redirects } = server;
      await waitWhileHeld();
      return redirects ? redirect("/other") : render(MessagePage, { message });
    },
    components: { MessagePage },
  }),
  "/pages/other.tsx": page({
    GET: () => render(MessagePage, { message: "other" }),
    components: { MessagePage },
  }),
});

const text = (selector: string) => document.querySelector(selector)?.textContent;

const waitForPendingWork = () => new Promise((resolve) => setTimeout(resolve, 20));

const notifyHotUpdate = () => window.dispatchEvent(new Event("crossbuck:hot-update"));

afterEach(() => {
  server.message = "v1";
  server.redirects = false;
  heldResponses.releases = undefined;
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

  test("実行し直している間に遷移したら、その結果を使わない", async () => {
    await open("/message");
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    const releases = holdResponses();
    notifyHotUpdate();
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    await navigate("/other");
    releases[0]?.();
    await waitForPendingWork();
    expect(text("h1")).toBe("other");
    expect(reload).not.toHaveBeenCalled();
  });

  test("遷移の途中で差し替わったら、遷移が終わったあとに遷移先のハンドラを実行し直す", async () => {
    await open("/other");
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    const releases = holdResponses();
    const navigation = navigate("/message");
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    heldResponses.releases = undefined;
    server.message = "v2";
    notifyHotUpdate();
    releases[0]?.();
    await navigation;
    await vi.waitFor(() => expect(text("h1")).toBe("v2"));
    expect(location.pathname).toBe("/message");
    expect(reload).not.toHaveBeenCalled();
  });

  test("実行し直しの応答が遷移より遅く届いても、ページを読み直さない", async () => {
    await open("/message");
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    const releases = holdResponses();
    const navigation = navigate("/message?next");
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    server.message = "v2";
    notifyHotUpdate();
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    heldResponses.releases = undefined;
    releases[0]?.();
    await navigation;
    releases[1]?.();
    await vi.waitFor(() => expect(text("h1")).toBe("v2"));
    await waitForPendingWork();
    expect(reload).not.toHaveBeenCalled();
  });

  test("実行し直している間にURLのハッシュだけが変わっても、その結果を使う", async () => {
    await open("/message");
    const releases = holdResponses();
    server.message = "v2";
    notifyHotUpdate();
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    location.hash = "#section";
    releases[0]?.();
    await vi.waitFor(() => expect(text("h1")).toBe("v2"));
  });

  test("続けて差し替わったら、最後に実行し直した結果だけを使う", async () => {
    await open("/message");
    const releases = holdResponses();
    server.message = "v2";
    notifyHotUpdate();
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    server.message = "v3";
    notifyHotUpdate();
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[0]?.();
    await waitForPendingWork();
    expect(text("h1")).toBe("v1");
    releases[1]?.();
    await vi.waitFor(() => expect(text("h1")).toBe("v3"));
  });
});
