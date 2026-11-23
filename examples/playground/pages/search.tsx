import { json } from "crossbuck";

export const QUERY = async ({ request }: { request: Request }) => json({ received: await request.text() });
