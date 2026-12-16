import "./style.css";
import { hydrate } from "crossbuck/client";
import { Document, pages, root } from "./pages";

await hydrate(pages, { root, document: Document });
document.body.dataset.hydrated = "true";
