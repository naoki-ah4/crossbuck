import { render } from "crossbuck";
import { MainLayout } from "../layouts/main";
import styles from "./home.module.css";

export const GET = () => render(HomePage, { message: "home" }, { layout: MainLayout });

const HomePage = ({ message }: { message: string }) => <h1 className={styles.heading}>{message}</h1>;
