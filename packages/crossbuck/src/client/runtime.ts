import { flushSync } from "react-dom";
import { type View, viewStore } from "./view.js";
import type { PageData } from "../shared/page-data.js";

type Runtime = {
  loadView: ((pageData: PageData, url: string) => Promise<View>) | undefined;
  hasPage: (pathname: string) => boolean;
  latestNavigationId: number;
  latestRefreshId: number;
  renderingNavigation: boolean;
};

export const runtime: Runtime = {
  loadView: undefined,
  hasPage: () => false,
  latestNavigationId: 0,
  latestRefreshId: 0,
  renderingNavigation: false,
};

export const renderView = (view: View) => {
  runtime.renderingNavigation = true;
  try {
    flushSync(() => viewStore.set(view));
  } finally {
    runtime.renderingNavigation = false;
  }
};
