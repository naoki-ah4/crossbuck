import { createApp } from "crossbuck"
import { pages } from "./pages"

const app = createApp(pages, { error: "/errors/error.tsx" })

export default { fetch: app.fetch }
