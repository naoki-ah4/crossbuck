import { createElement } from "react"
import { hydrateRoot } from "react-dom/client"
import { findComponent, pageDataElementId, rootElementId, type PageData } from "./page-module.js"
import type { PageLoaders } from "./app.js"

const readPageData = (): PageData => {
  const text = document.getElementById(pageDataElementId)?.textContent
  if (!text) {
    throw new Error(`#${pageDataElementId} が見つかりません`)
  }
  const data = JSON.parse(text)
  if (typeof data.page !== "string" || typeof data.component !== "string" || typeof data.props !== "object") {
    throw new Error(`#${pageDataElementId} の内容が正しくありません`)
  }
  return {
    page: data.page,
    component: data.component,
    layout: typeof data.layout === "string" ? data.layout : undefined,
    props: data.props,
  }
}

export const hydrate = async <M>(pages: PageLoaders<M>): Promise<void> => {
  const pageData = readPageData()
  const load = new Map(Object.entries(pages)).get(pageData.page)
  if (!load) {
    throw new Error(`${pageData.page} が client.ts の import.meta.glob に含まれていません`)
  }
  const page = await load()
  const component = findComponent(page, pageData.component)
  if (!component) {
    throw new Error(`${pageData.page} に ${pageData.component} が見つかりません`)
  }
  const layout = pageData.layout ? findComponent(page, pageData.layout) : undefined
  if (pageData.layout && !layout) {
    throw new Error(`${pageData.page} に ${pageData.layout} が見つかりません`)
  }
  const root = document.getElementById(rootElementId)
  if (!root) {
    throw new Error(`#${rootElementId} が見つかりません`)
  }
  const element = createElement(component, pageData.props)
  hydrateRoot(root, layout ? createElement(layout, null, element) : element)
}
