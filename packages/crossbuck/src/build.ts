import { createBuilder } from "vite"
import { crossbuck } from "./vite-plugin.js"

export const runBuild = async (): Promise<void> => {
  const builder = await createBuilder({ plugins: [crossbuck()] })
  const { client, ssr } = builder.environments
  if (!client || !ssr) {
    throw new Error("Vite's client and ssr environments were not found")
  }
  await builder.build(client)
  await builder.build(ssr)
}
