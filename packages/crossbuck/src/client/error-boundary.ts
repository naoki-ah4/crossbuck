import { Component, type ReactNode } from "react";
import { runtime } from "./runtime.js";
import { toError } from "../shared/guards.js";

type NavigationErrorBoundaryState = {
  thrown: { error: Error; duringNavigation: boolean } | undefined;
};

/** 遷移した先の描画で起きた例外を受け、サーバーにエラー画面を描画させるためにページを読み直す */
export class NavigationErrorBoundary extends Component<{ children: ReactNode }, NavigationErrorBoundaryState> {
  override state: NavigationErrorBoundaryState = { thrown: undefined };

  static getDerivedStateFromError<E>(error: E): NavigationErrorBoundaryState {
    return { thrown: { error: toError(error), duringNavigation: runtime.renderingNavigation } };
  }

  override componentDidCatch() {
    if (this.state.thrown?.duringNavigation) {
      location.reload();
    }
  }

  override render() {
    const { thrown } = this.state;
    if (thrown && !thrown.duringNavigation) {
      throw thrown.error;
    }
    return thrown ? null : this.props.children;
  }
}
