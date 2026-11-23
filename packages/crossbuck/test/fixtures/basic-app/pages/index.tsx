import { render } from "crossbuck";
import { MainLayout } from "../layouts/main";

export const GET = () => render(HomePage, { message: "home" }, { layout: MainLayout });

const HomePage = ({ message }: { message: string }) => <h1>{message}</h1>;
