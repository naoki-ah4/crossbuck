import { createApp } from "crossbuck";
import { Document, pages, root } from "./pages";

const app = createApp(pages, { root, document: Document, error: "/errors/error.tsx" });

export default { fetch: app.fetch };
