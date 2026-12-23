import "@vitejs/plugin-react/preamble";
import { hydrate } from "crossbuck/client";
import { Document, pages, root } from "./pages";

await hydrate(pages, { root, document: Document });
