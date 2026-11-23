import { createApp } from "crossbuck";
import { pages, root } from "./pages";

const app = createApp(pages, { root, error: "/errors/error.tsx" });

export default { fetch: app.fetch };
