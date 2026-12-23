import { isObject } from "../shared/guards.js";

export type HistoryState = {
  scrollY: number;
  entryKey?: string;
};

export const createHistoryEntryKey = (): string => `${Date.now()}-${Math.random()}`;

export const readHistoryEntryKey = <T>(state: T): string | undefined =>
  isObject(state) && "entryKey" in state && typeof state.entryKey === "string" ? state.entryKey : undefined;

export const rememberScrollPosition = () => {
  const state: HistoryState = { scrollY: window.scrollY };
  history.replaceState(state, "");
};

export const readScrollY = <T>(state: T): number | undefined =>
  isObject(state) && "scrollY" in state && typeof state.scrollY === "number" ? state.scrollY : undefined;
