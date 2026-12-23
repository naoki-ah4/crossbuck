import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { crossbuckNotFoundHandler } from "crossbuck";
import { Hono } from "hono";
import crossbuck from "./server";

const app = new Hono();
app.use(serveStatic({ root: "./dist/client" }));
app.route("/", crossbuck);
app.notFound(crossbuckNotFoundHandler(crossbuck));

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) }, ({ port }) => {
  console.log(`http://localhost:${port}`);
});
