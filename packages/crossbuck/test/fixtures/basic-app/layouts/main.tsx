import { Link } from "crossbuck/client"
import { useEffect, type ReactNode } from "react"

export const MainLayout = ({ children }: { children: ReactNode }) => {
  useEffect(() => {
    document.body.dataset.hydrated = "true"
  }, [])
  return (
    <main>
      <Link href="/">home</Link>
      <Link href="/plain">plain</Link>
      {children}
    </main>
  )
}
