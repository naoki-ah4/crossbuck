import { readFile } from "node:fs/promises"
import path from "node:path"
import type { Manifest, Plugin } from "vite"
import { transformPageModule } from "./page-transform.js"

const documentModuleId = "virtual:crossbuck/document"
const resolvedDocumentModuleId = `\0${documentModuleId}`

export const clientEntryFile = "client.ts"
export const serverEntryFile = "server.ts"
export const defaultOutDir = "dist"

export type OutputDirectories = {
  client: string
  server: string
}

export const outputDirectories = (outDir: string): OutputDirectories => ({
  client: path.join(outDir, "client"),
  server: path.join(outDir, "server"),
})

export type CrossbuckPluginOptions = {
  outDir?: string
}

const devClientEntryTags = `<script type="module" src="/@vite/client"></script><script type="module" src="/${clientEntryFile}"></script>`

const readClientManifest = async (clientDirectory: string): Promise<Manifest> => {
  const manifestPath = path.join(clientDirectory, ".vite/manifest.json")
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"))
  if (typeof manifest !== "object" || manifest === null) {
    throw new Error(`Failed to read ${manifestPath}`)
  }
  return manifest
}

const buildClientEntryTags = (manifest: Manifest, base: string): string => {
  const entry = manifest[clientEntryFile]
  if (!entry) {
    throw new Error(`${clientEntryFile} is missing from the client manifest`)
  }
  const preloads = (entry.imports ?? [])
    .map((key) => manifest[key]?.file)
    .filter((file) => file !== undefined)
    .map((file) => `<link rel="modulepreload" href="${base}${file}">`)
  const styles = (entry.css ?? []).map((file) => `<link rel="stylesheet" href="${base}${file}">`)
  return [...styles, ...preloads, `<script type="module" src="${base}${entry.file}"></script>`].join("")
}

export const crossbuck = ({ outDir = defaultOutDir }: CrossbuckPluginOptions = {}): Plugin => {
  const directories = outputDirectories(outDir)
  const resolved = { root: "", base: "/", command: "serve" }
  return {
    name: "crossbuck",
    config: (_, { command }) => ({
      ssr: { noExternal: command === "build" ? true : ["crossbuck"] },
      environments: {
        client: {
          build: {
            outDir: directories.client,
            manifest: true,
            rolldownOptions: { input: clientEntryFile },
          },
        },
        ssr: {
          define:
            command === "build" ? { "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV ?? "production") } : {},
          build: {
            outDir: directories.server,
            rolldownOptions: { input: { index: serverEntryFile } },
          },
        },
      },
    }),
    configResolved: (config) => {
      resolved.root = config.root
      resolved.base = config.base
      resolved.command = config.command
    },
    resolveId: (id) => (id === documentModuleId ? resolvedDocumentModuleId : undefined),
    load: async (id) => {
      if (id !== resolvedDocumentModuleId) {
        return undefined
      }
      const tags =
        resolved.command === "build"
          ? buildClientEntryTags(await readClientManifest(path.resolve(resolved.root, directories.client)), resolved.base)
          : devClientEntryTags
      return `export const clientEntryTags = ${JSON.stringify(tags)}`
    },
    transform: {
      filter: { id: /\.[jt]sx?$/ },
      handler(code, id) {
        if (!id.startsWith(`${resolved.root}/pages/`)) {
          return undefined
        }
        const environment = this.environment.config.consumer === "server" ? "server" : "client"
        return { code: transformPageModule(id, code, environment), map: null }
      },
    },
  }
}
