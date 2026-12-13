import { render } from "crossbuck";

export const GET = () => render(HomePage, { message: "Hello, Crossbuck!" });

const HomePage = ({ message }: { message: string }) => <h1>{message}</h1>;
