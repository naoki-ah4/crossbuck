const hits = { count: 0 };

export const GET = async () => {
  hits.count += 1;
  return new Response(`<!doctype html><html><body><h1>plain HTML, hits: ${hits.count}</h1></body></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
};
