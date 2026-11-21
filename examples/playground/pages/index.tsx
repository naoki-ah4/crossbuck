import { render } from "crossbuck"

export async function GET() {
  return render(HomePage, { message: "Hello, Crossbuck!" })
}

function HomePage({ message }: { message: string }) {
  return <h1>{message}</h1>
}
