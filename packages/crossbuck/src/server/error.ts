type StatusRange<End extends number, Statuses extends number[] = []> = Statuses["length"] extends End
  ? Statuses[number]
  : StatusRange<End, [...Statuses, Statuses["length"]]>;

/** 400から599までのステータス */
export type ErrorStatus = Exclude<StatusRange<600>, StatusRange<400>>;

export const isErrorStatus = (status: number): status is ErrorStatus =>
  Number.isInteger(status) && status >= 400 && status <= 599;

export type ErrorResult = {
  readonly kind: "error";
  readonly status: ErrorStatus;
};

/** エラー画面をそのステータスで表示する */
export const error = (status: ErrorStatus): ErrorResult => {
  if (!isErrorStatus(status)) {
    throw new RangeError(`error() takes a status from 400 to 599, but got ${String(status)}`);
  }
  return { kind: "error", status };
};
