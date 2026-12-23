import { readFileSync } from "node:fs";
import { render } from "crossbuck";

export const GET = () => render(FilePage, { size: readFileSync(import.meta.filename).length });

const FilePage = ({ size }: { size: number }) => <h1>{size}</h1>;
