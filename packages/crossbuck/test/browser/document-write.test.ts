import { afterEach, describe, expect, inject, test, vi } from "vitest";
import { commands } from "vitest/browser";

const appUrl = inject("appUrl");

afterEach(async () => {
  await commands.closeTab();
});

const openAndMark = async (pathname: string) => {
  await commands.openTab(`${appUrl}${pathname}`);
  await commands.markTab();
};

const followPlainLink = async () => {
  await commands.clickInTab('a[href="/plain"]');
  await vi.waitFor(async () => expect(await commands.textInTab("h1")).toBe("plain"));
};

describe("render()以外のHTMLへの遷移（別のタブ）", () => {
  test("1回のリクエストで受け取ったHTMLに、ページを読み直さずに置き換える", async () => {
    await openAndMark("/users/1");
    await followPlainLink();
    expect(await commands.pathnameOfTab()).toBe("/plain");
    expect(await commands.isTabMarked()).toBe(true);
    const plainRequests = (await commands.requestedPathnamesInTab()).filter((pathname) => pathname === "/plain");
    expect(plainRequests).toHaveLength(1);
  });

  test("置き換えたあとにページ内のハッシュリンクを押しても、読み直さない", async () => {
    await openAndMark("/users/1");
    await followPlainLink();
    await commands.clickInTab('a[href="#end"]');
    await commands.clickInTab('a[href="#end"]');
    expect(await commands.isTabMarked()).toBe(true);
    const plainRequests = (await commands.requestedPathnamesInTab()).filter((pathname) => pathname === "/plain");
    expect(plainRequests).toHaveLength(1);
  });

  test("置き換えたあとに戻ると、前のURLを読み直して表示する", async () => {
    await openAndMark("/users/1");
    await followPlainLink();
    await commands.goBackInTab();
    await vi.waitFor(async () => expect(await commands.textInTab("h1")).toBe("user 1"));
    expect(await commands.pathnameOfTab()).toBe("/users/1");
    expect(await commands.isTabMarked()).toBe(false);
  });
});
