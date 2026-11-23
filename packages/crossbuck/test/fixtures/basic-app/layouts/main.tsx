import { Link } from "crossbuck/client";
import type { ReactNode } from "react";

export const MainLayout = ({ children }: { children: ReactNode }) => (
  <main>
    <Link href="/">home</Link>
    <Link href="/plain">plain</Link>
    {children}
  </main>
);
