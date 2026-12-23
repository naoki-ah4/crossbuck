const decodeHash = (hash: string): string => {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return hash.slice(1);
  }
};

const findHashTarget = (hash: string): HTMLElement | null =>
  hash === "" ? null : document.getElementById(decodeHash(hash));

/** URLのハッシュと同じidの要素があればそこを、なければページの一番上を表示する */
export const scrollToHashOrTop = (finalUrl: string) => {
  const { hash } = new URL(finalUrl, location.href);
  const target = findHashTarget(hash);
  if (target) {
    target.scrollIntoView();
  } else {
    window.scrollTo(0, 0);
  }
};

/** ブラウザのハッシュの移動と同じ位置を表示する。同じidの要素がなければ動かさない */
export const scrollToHashInPage = (hash: string) => {
  if (hash === "") {
    window.scrollTo(0, 0);
  } else {
    findHashTarget(hash)?.scrollIntoView();
  }
};
