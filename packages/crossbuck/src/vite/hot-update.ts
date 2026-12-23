import { hotUpdateEventName } from "../shared/hot-update.js";

export const hotUpdateModuleId = "virtual:crossbuck/hot-update";
export const resolvedHotUpdateModuleId = `\0${hotUpdateModuleId}`;

export const hotUpdateModule = `import.meta.hot.on("vite:afterUpdate", ({ updates }) => {
  if (updates.some(({ type }) => type === "js-update")) {
    window.dispatchEvent(new Event(${JSON.stringify(hotUpdateEventName)}));
  }
});`;
