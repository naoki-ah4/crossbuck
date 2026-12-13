import { createApp } from "crossbuck";
import { Document, pages, root } from "./pages";

export default createApp(pages, { root, document: Document });
