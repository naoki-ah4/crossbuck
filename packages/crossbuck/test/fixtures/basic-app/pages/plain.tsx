export const GET = () =>
  new Response(
    '<!doctype html><html><head><title>plain</title></head><body><h1>plain</h1><a href="#end">end</a><p id="end">end</p></body></html>',
    {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    },
  );
