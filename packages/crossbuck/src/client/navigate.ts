import {
  type HistoryState,
  createHistoryEntryKey,
  readHistoryEntryKey,
  rememberScrollPosition,
  readScrollY,
} from "./history.js";
import { refreshPage } from "./refresh.js";
import { requestNavigation, failedNavigation } from "./request-navigation.js";
import { runtime, renderView } from "./runtime.js";
import { scrollToHashInPage, scrollToHashOrTop } from "./scroll.js";
import { toPageInstanceKey, viewStore } from "./view.js";

type NavigateOptions = {
  replace?: boolean;
};

type NavigationSteps = {
  /** 履歴に書き込めたかを返す。Navigation APIのnavigateイベントで止められるとfalse */
  commitHistory: (finalUrl: string) => boolean;
  reload: () => void;
  /** 描画したあとのスクロール。finalUrlは履歴に書き込んだURL */
  scroll: (finalUrl: string) => void;
};

const replaceDocument = (html: string) => {
  document.open();
  document.write(html);
  document.close();
  const replacedPageKey = toPageInstanceKey(location.href);
  history.scrollRestoration = "auto";
  window.addEventListener("popstate", () => {
    if (toPageInstanceKey(location.href) !== replacedPageKey) {
      location.reload();
    }
  });
};

const runNavigation = async (url: string, { commitHistory, reload, scroll }: NavigationSteps): Promise<void> => {
  const navigationId = ++runtime.latestNavigationId;
  const { latestRefreshId } = runtime;
  const result = await requestNavigation(url).catch(() => failedNavigation);
  if (navigationId !== runtime.latestNavigationId) {
    return;
  }
  if (result.kind === "failed") {
    location.assign(url);
    return;
  }
  if (result.kind === "reload") {
    reload();
    return;
  }
  if (!commitHistory(result.url)) {
    return;
  }
  if (result.kind === "document") {
    replaceDocument(result.html);
    return;
  }
  renderView(result.view);
  scroll(result.url);
  const hotUpdatedDuringNavigation = latestRefreshId !== runtime.latestRefreshId;
  if (hotUpdatedDuringNavigation) {
    void refreshPage();
  }
};

export const navigate = async (url: string, { replace = false }: NavigateOptions = {}): Promise<void> => {
  if (!viewStore.get()) {
    location.assign(url);
    return;
  }
  rememberScrollPosition();
  await runNavigation(url, {
    commitHistory: (finalUrl) => {
      const state: HistoryState = { scrollY: 0, entryKey: createHistoryEntryKey() };
      if (replace) {
        history.replaceState(state, "", finalUrl);
      } else {
        history.pushState(state, "", finalUrl);
      }
      return readHistoryEntryKey(history.state) === state.entryKey;
    },
    reload: () => location.assign(url),
    scroll: scrollToHashOrTop,
  });
};

const restoreScroll = <T>(state: T, scrollWithoutSavedPosition: () => void) => {
  const scrollY = readScrollY(state);
  if (scrollY === undefined) {
    scrollWithoutSavedPosition();
  } else {
    window.scrollTo(0, scrollY);
  }
};

const cancelPendingNavigation = () => {
  runtime.latestNavigationId++;
};

/** ブラウザは、戻る・進むのほかに、ハッシュだけの移動でもpopstateを発火する */
export const handlePopState = async ({ state }: PopStateEvent): Promise<void> => {
  if (viewStore.get()?.pageInstanceKey === toPageInstanceKey(location.href)) {
    cancelPendingNavigation();
    restoreScroll(state, () => scrollToHashInPage(location.hash));
    return;
  }
  await runNavigation(location.href, {
    commitHistory: () => true,
    reload: () => location.reload(),
    scroll: () => restoreScroll(state, () => scrollToHashOrTop(location.href)),
  });
};
