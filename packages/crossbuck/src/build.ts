import { createBuilder } from "vite"
import { crossbuck } from "./vite-plugin.js"

export const runBuild = async (): Promise<void> => {
  const builder = await createBuilder({ plugins: [crossbuck()] })
  const { client, ssr } = builder.environments
  if (!client || !ssr) {
    throw new Error("Viteのclientとssrの環境が見つかりません")
  }
  await builder.build(client)
  await builder.build(ssr)
}
