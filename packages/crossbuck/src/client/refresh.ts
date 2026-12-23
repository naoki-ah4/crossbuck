import { requestNavigation, failedNavigation } from "./request-navigation.js";
import { runtime, renderView } from "./runtime.js";
import { viewStore } from "./view.js";

/** ハンドラを実行し直し、コンポーネントの状態を残したまま、今のページのpropsを新しくする */
export const refreshPage = async (): Promise<void> => {
  const refreshId = ++runtime.latestRefreshId;
  const current = viewStore.get();
  const result = await requestNavigation(location.href).catch(() => failedNavigation);
  if (current !== viewStore.get() || refreshId !== runtime.latestRefreshId) {
    return;
  }
  if (
    result.kind === "page" &&
    result.view.pageData.page === current?.pageData.page &&
    result.view.pageInstanceKey === current.pageInstanceKey
  ) {
    renderView(result.view);
    return;
  }
  location.reload();
};
