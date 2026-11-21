import { redirect, render } from "crossbuck"

export const GET = async ({ params }: { params: Record<string, string> }) => {
  if (params.id === "me") {
    return redirect("/users/1", 302)
  }
  return render(UserPage, { id: params.id ?? "" }, { layout: Layout })
}

const Layout = ({ children }: { children: React.ReactNode }) => (
  <main>
    <header>Playground</header>
    {children}
  </main>
)

const UserPage = ({ id }: { id: string }) => <h1>User {id}</h1>
