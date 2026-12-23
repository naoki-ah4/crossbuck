import { render } from "crossbuck";
import { label } from "../lib/package/index";

export const GET = () => render(FilePage, {});

const FilePage = () => <h1>{label}</h1>;
