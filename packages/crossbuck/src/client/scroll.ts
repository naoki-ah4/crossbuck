const decodeHash = (hash: string): string => {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return hash.slice(1);
  }
};

/** URLのハッシュと同じidの要素があればそこを、なければページの一番上を表示する */
export const scrollToHashOrTop = (finalUrl: string) => {
  const { hash } = new URL(finalUrl, location.href);
  const target = hash === "" ? null : document.getElementById(decodeHash(hash));
  if (target) {
    target.scrollIntoView();
  } else {
    window.scrollTo(0, 0);
  }
};
