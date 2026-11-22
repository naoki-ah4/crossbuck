import { createApp } from "crossbuck"
import { pages } from "./pages"

const app = createApp(pages)

export default { fetch: app.fetch }
