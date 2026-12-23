import type { Handler } from "crossbuck";

export const QUERY: Handler = async ({ request, c }) => c.json({ received: await request.text() });
