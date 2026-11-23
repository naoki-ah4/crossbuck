import { hydrate } from "crossbuck/client";
import { pages, root } from "./pages";

await hydrate(pages, { root });
document.body.dataset.hydrated = "true";
