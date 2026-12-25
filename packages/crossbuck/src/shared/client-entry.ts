/** ブラウザの入口が読み込むファイルのURL */
export type ClientEntry = {
  modules: string[];
  preloads: string[];
  styles: string[];
  /** ページのキーごとの、ページのモジュールが読み込むCSSのURL */
  pageStyles: Record<string, string[]>;
  /** ページのキーごとの、ページのチャンクとそれが静的にimportするチャンクのURL */
  pageModules: Record<string, string[]>;
};
