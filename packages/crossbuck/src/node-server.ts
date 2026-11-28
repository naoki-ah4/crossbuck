import { serve } from "@hono/node-server";
import app from "virtual:crossbuck/server-entry";
import { resolvePort } from "./resolve-port.js";

const port = resolvePort(process.argv.slice(2), process.env);
serve({ fetch: (request) => app.fetch(request), port }, () => {
  console.log(`http://localhost:${port}`);
});
