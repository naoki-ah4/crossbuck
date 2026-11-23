import { describe, expect, test, vi } from "vitest";
import { navigate } from "crossbuck/client";
import { render, type HandlerContext } from "crossbuck";
import { page } from "../helpers/app.js";
import { createClientTest } from "../helpers/client.js";

const PostPage = ({ id }: { id: string }) => <h1>post {id}</h1>;

const { open, navigationRequests, requests } = createClientTest(
  {
    "/pages/index.tsx": page({ GET: () => render(PostPage, { id: "index" }), components: { PostPage } }),
    "/pages/posts/[id].tsx": page({
      GET: ({ params }: HandlerContext) => render(PostPage, { id: params.id ?? "" }),
      components: { PostPage },
    }),
  },
  { basePath: "/blog" },
);

const heading = () => document.querySelector("h1")?.textContent;

describe("basePath", () => {
  test("basePathを含めたパスで、ページに遷移する", async () => {
    await open("/blog/posts/1");
    await navigate("/blog/posts/2");
    expect(heading()).toBe("post 2");
    await navigate("/blog");
    expect(heading()).toBe("post index");
    await navigate("/blog/posts/3");
    await navigate("/blog/");
    expect(heading()).toBe("post index");
    expect(navigationRequests()).toEqual(["/blog/posts/2", "/blog", "/blog/posts/3", "/blog/"]);
  });

  test("basePathの外のパスは、fetchせずにブラウザで開く", async () => {
    await open("/blog/posts/1");
    const assign = vi.spyOn(location, "assign").mockImplementation(() => undefined);
    await navigate("/posts/2");
    expect(requests()).toEqual([]);
    expect(assign).toHaveBeenCalledWith("/posts/2");
  });
});
