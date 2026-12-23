/** ブラウザの入口が読み込むファイルのURL */
export type ClientEntry = {
  modules: string[];
  preloads: string[];
  styles: string[];
  /** ページのキーごとの、ページのモジュールが読み込むCSSのURL */
  pageStyles: Record<string, string[]>;
};
