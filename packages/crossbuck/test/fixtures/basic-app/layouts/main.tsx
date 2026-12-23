import { Link } from "crossbuck/client";
import type { ReactNode } from "react";
import styles from "./main.module.css";

export const MainLayout = ({ children }: { children: ReactNode }) => (
  <main className={styles.main}>
    <Link href="/">home</Link>
    <Link href="/plain">plain</Link>
    {children}
  </main>
);
