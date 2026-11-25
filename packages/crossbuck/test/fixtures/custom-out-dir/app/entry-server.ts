import { createApp } from "crossbuck";
import { pages, root } from "./pages";

const app = createApp(pages, { root });

export default { fetch: app.fetch };
