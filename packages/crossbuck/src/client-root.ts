import type { Root } from "react-dom/client";

export const hydratedRoot: { current: Root | undefined } = { current: undefined };

/** テストで、ハイドレートしたdocumentを次のテストのために手放す */
export const unmountHydratedRoot = (): void => {
  hydratedRoot.current?.unmount();
  hydratedRoot.current = undefined;
};
