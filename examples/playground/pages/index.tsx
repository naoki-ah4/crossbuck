import { render } from "crossbuck";
import { MainLayout } from "../layouts/main";

export const GET = async () => render(HomePage, { message: "Hello, Crossbuck!" }, { layout: MainLayout });

const HomePage = ({ message }: { message: string }) => (
  <>
    <h1>{message}</h1>
    <div style={{ height: "3000px" }}>tall</div>
  </>
);
