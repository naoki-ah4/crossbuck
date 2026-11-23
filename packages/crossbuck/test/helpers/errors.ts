/** 失敗するはずの処理を実行し、エラーのメッセージを返す */
export const errorMessageOf = async <T>(run: () => T | Promise<T>): Promise<string> => {
  try {
    await run();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("expected the operation to fail");
};
