import type { Plugin } from "vite"
import { transformPageModule } from "./page-transform.js"

const documentModuleId = "virtual:crossbuck/document"
const resolvedDocumentModuleId = `\0${documentModuleId}`

const devClientEntryTags =
  '<script type="module" src="/@vite/client"></script><script type="module" src="/client.ts"></script>'

export const crossbuck = (): Plugin => {
  const pagesDirectory = { path: "" }
  return {
    name: "crossbuck",
    config: () => ({ ssr: { noExternal: ["crossbuck"] } }),
    configResolved: (config) => {
      pagesDirectory.path = `${config.root}/pages/`
    },
    resolveId: (id) => (id === documentModuleId ? resolvedDocumentModuleId : undefined),
    load: (id) =>
      id === resolvedDocumentModuleId ? `export const clientEntryTags = ${JSON.stringify(devClientEntryTags)}` : undefined,
    transform: {
      filter: { id: /\.[jt]sx?$/ },
      handler(code, id) {
        if (!id.startsWith(pagesDirectory.path)) {
          return undefined
        }
        const environment = this.environment.config.consumer === "server" ? "server" : "client"
        return { code: transformPageModule(id, code, environment), map: null }
      },
    },
  }
}
