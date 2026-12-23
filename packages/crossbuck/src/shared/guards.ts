export const toError = <T>(thrown: T): Error => (thrown instanceof Error ? thrown : new Error(String(thrown)));

export const isObject = <T>(value: T): value is T & object => typeof value === "object" && value !== null;

type Callable = ((...args: never[]) => void) | (abstract new (...args: never[]) => object);

/** 引数と戻り値の型は実行時に確かめられないので、関数であることだけを確かめる */
const isFunctionOf = <F, V>(value: V): value is V & F => typeof value === "function";

export const functionOf =
  <F extends Callable>() =>
  <V>(value: V): F | undefined =>
    isFunctionOf<F, V>(value) ? value : undefined;
