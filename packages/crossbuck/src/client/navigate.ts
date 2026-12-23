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
import { scrollToHashOrTop } from "./scroll.js";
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
  window.addEventListener("popstate", () => location.reload());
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
        // 戻るときに、前のページを描画する前にスクロールさせない
        history.scrollRestoration = "manual";
        history.pushState(state, "", finalUrl);
        history.scrollRestoration = "auto";
      }
      return readHistoryEntryKey(history.state) === state.entryKey;
    },
    reload: () => location.assign(url),
    scroll: scrollToHashOrTop,
  });
};

export const restoreScroll = <T>(state: T) => {
  window.scrollTo(0, readScrollY(state));
  history.scrollRestoration = "auto";
};

export const handlePopState = async (event: PopStateEvent): Promise<void> => {
  const isSamePage = viewStore.get()?.pageInstanceKey === toPageInstanceKey(location.href);
  if (isSamePage && history.scrollRestoration === "auto") {
    runtime.latestNavigationId++;
    return;
  }
  await runNavigation(location.href, {
    commitHistory: () => true,
    reload: () => location.reload(),
    scroll: () => restoreScroll(event.state),
  });
};
