import { createApp } from "crossbuck";
import { Document, pages, root } from "./pages";

const app = createApp(pages, { root, document: Document });

export default { fetch: app.fetch };
