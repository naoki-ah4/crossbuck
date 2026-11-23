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
    countInTab: (selector: string) => Promise<number>
    errorsInTab: () => Promise<string[]>
  }
}

type Tab = {
  page: Page
  requestedPathnames: string[]
  errors: string[]
}

type CommandContext = Parameters<BrowserCommand>[0]

/** テストファイルは並列に動くので、タブはテストファイルごとに持つ */
const tabs = new Map<string, Tab>()

const tabKey = ({ testPath, sessionId }: CommandContext): string => testPath ?? sessionId

const currentTab = (context: CommandContext): Tab => {
  const tab = tabs.get(tabKey(context))
  if (!tab) {
    throw new Error("no tab is open")
  }
  return tab
}

const currentPage = (context: CommandContext): Page => currentTab(context).page

const openTab: BrowserCommand<[url: string]> = async (context, url) => {
  const page = await context.context.newPage()
  const tab: Tab = { page, requestedPathnames: [], errors: [] }
  tabs.set(tabKey(context), tab)
  page.on("request", (request) => tab.requestedPathnames.push(new URL(request.url()).pathname))
  page.on("console", (message) => {
    if (message.type() === "error" && !message.location().url.endsWith("/favicon.ico")) {
      tab.errors.push(message.text())
    }
  })
  page.on("pageerror", (error) => tab.errors.push(error.message))
  await page.goto(url)
  await page.waitForSelector('body[data-hydrated="true"]')
}

const closeTab: BrowserCommand = async (context) => {
  await tabs.get(tabKey(context))?.page.close()
  tabs.delete(tabKey(context))
}

const clickInTab: BrowserCommand<[selector: string]> = async (context, selector) => {
  await currentPage(context).click(selector)
}

const goBackInTab: BrowserCommand = async (context) => {
  await currentPage(context).goBack()
}

const textInTab: BrowserCommand<[selector: string]> = async (context, selector) =>
  currentPage(context).locator(selector).textContent({ timeout: 1000 })

const pathnameOfTab: BrowserCommand = async (context) => new URL(currentPage(context).url()).pathname

const requestedPathnamesInTab: BrowserCommand = async (context) => currentTab(context).requestedPathnames

const markTab: BrowserCommand = async (context) => {
  await currentPage(context).evaluate(() => Reflect.set(window, "crossbuckTestMarker", true))
}

const isTabMarked: BrowserCommand = async (context) =>
  currentPage(context).evaluate(() => Reflect.get(window, "crossbuckTestMarker") === true)

const countInTab: BrowserCommand<[selector: string]> = async (context, selector) =>
  currentPage(context).locator(selector).count()

const errorsInTab: BrowserCommand = async (context) => currentTab(context).errors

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
  countInTab,
  errorsInTab,
}
