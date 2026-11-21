import { createApp } from "crossbuck"

const app = createApp(import.meta.glob("/pages/**/*.tsx"))

export default { fetch: app.fetch }
