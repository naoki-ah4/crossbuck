import type { ReactNode } from "react"

export const MainLayout = ({ children }: { children: ReactNode }) => (
  <main>
    <header>Playground</header>
    {children}
  </main>
)
