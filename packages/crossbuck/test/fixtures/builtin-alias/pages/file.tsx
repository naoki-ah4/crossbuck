import { render } from "crossbuck";
import { label } from "../lib/file";

export const GET = () => render(FilePage, {});

const FilePage = () => <h1>{label}</h1>;
