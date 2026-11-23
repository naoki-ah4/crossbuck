import { Link } from "crossbuck/client";
import { useState, type ReactNode } from "react";

export const MainLayout = ({ children }: { children: ReactNode }) => {
  const [layoutCount, setLayoutCount] = useState(0);
  return (
    <main>
      <header>
        <nav>
          <Link href="/">Home</Link> | <Link href="/users/1">User 1</Link> | <Link href="/users/2">User 2</Link> |{" "}
          <Link href="/users/me">Me</Link> | <Link href="/search">Search</Link> | <Link href="/plain">Plain</Link> |{" "}
          <Link href="/nope">Nope</Link> | <a href="/users/3">User 3 (a)</a>
        </nav>
        <button type="button" onClick={() => setLayoutCount(layoutCount + 1)}>
          layout: {layoutCount}
        </button>
      </header>
      {children}
    </main>
  );
};
