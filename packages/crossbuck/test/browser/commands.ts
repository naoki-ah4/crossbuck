import type { Page } from "playwright"
import type { BrowserCommand } from "vitest/node"

declare module "vitest/browser" {
  interface BrowserCommands {
    openTab: (url: string) => Promise<void>
    closeTab: () => Promise<void>
    clickInTab: (selector: string) => Promise<void>
    goBackInTab: () => Promise<void>
    textInTab: (selector: string) => Promise<string | null>
    pathnameOfTab: () => Promise<string>
    requestedPathnamesInTab: () => Promise<string[]>
    markTab: () => Promise<void>
    isTabMarked: () => Promise<boolean>
  }
}

const tab: { page: Page | undefined; requestedPathnames: string[] } = { page: undefined, requestedPathnames: [] }

const currentPage = (): Page => {
  if (!tab.page) {
    throw new Error("no tab is open")
  }
  return tab.page
}

const openTab: BrowserCommand<[url: string]> = async ({ context }, url) => {
  const page = await context.newPage()
  tab.page = page
  tab.requestedPathnames = []
  page.on("request", (request) => tab.requestedPathnames.push(new URL(request.url()).pathname))
  await page.goto(url)
  await page.waitForSelector('body[data-hydrated="true"]')
}

const closeTab: BrowserCommand = async () => {
  await tab.page?.close()
  tab.page = undefined
}

const clickInTab: BrowserCommand<[selector: string]> = async (_, selector) => {
  await currentPage().click(selector)
}

const goBackInTab: BrowserCommand = async () => {
  await currentPage().goBack()
}

const textInTab: BrowserCommand<[selector: string]> = async (_, selector) =>
  currentPage().locator(selector).textContent({ timeout: 1000 })

const pathnameOfTab: BrowserCommand = async () => new URL(currentPage().url()).pathname

const requestedPathnamesInTab: BrowserCommand = async () => tab.requestedPathnames

const markTab: BrowserCommand = async () => {
  await currentPage().evaluate(() => Reflect.set(window, "crossbuckTestMarker", true))
}

const isTabMarked: BrowserCommand = async () =>
  currentPage().evaluate(() => Reflect.get(window, "crossbuckTestMarker") === true)

export const tabCommands = {
  openTab,
  closeTab,
  clickInTab,
  goBackInTab,
  textInTab,
  pathnameOfTab,
  requestedPathnamesInTab,
  markTab,
  isTabMarked,
}
