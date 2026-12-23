# 型の一覧

## crossbuck

| 型                         | 内容                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `Handler<E>`               | ページのハンドラ。`E` はHonoのEnv                                                     |
| `HandlerContext<E>`        | ハンドラが受け取る `{ request, params, c }`                                           |
| `HandlerResult`            | ハンドラが返せる値                                                                    |
| `HttpMethod`               | ハンドラの名前に使えるHTTPメソッド                                                    |
| `ErrorHandler<E>`          | エラー画面の `GET`                                                                    |
| `ErrorHandlerContext<E>`   | エラー画面の `GET` が受け取る値。`HandlerContext` に `status` と `cause` を足したもの |
| `ErrorStatus`              | 400から599までのステータス                                                            |
| `Layout`                   | `layout` に渡せるコンポーネント                                                       |
| `RenderOptions`            | `render()` の3つ目の引数                                                              |
| `RenderResult`             | `render()` の戻り値                                                                   |
| `ErrorResult`              | `error()` の戻り値                                                                    |
| `RedirectStatus`           | `redirect()` に渡せるステータス                                                       |
| `DocumentProps`            | Documentが受け取る `children`                                                         |
| `DocumentComponent<P>`     | Document。`P` は `documentProps` が返すprops                                          |
| `DocumentPropsContext`     | `documentProps` が受け取る `{ request, c }`                                           |
| `DocumentPropsResolver<P>` | `documentProps` に渡す関数                                                            |
| `AppOptions<P>`            | `createApp()` の2つ目の引数                                                           |
| `CrossbuckApp`             | `createApp()` の戻り値                                                                |
| `NotFoundHandler`          | `crossbuckNotFoundHandler()` の戻り値                                                 |
| `PageLoaders<M>`           | `import.meta.glob` で読み込んだページの一覧                                           |

## crossbuck/client

| 型                  | 内容                      |
| ------------------- | ------------------------- |
| `LinkProps`         | `<Link>` のprops          |
| `HydrateOptions<P>` | `hydrate()` の2つ目の引数 |

## crossbuck/vite

| 型                       | 内容                 |
| ------------------------ | -------------------- |
| `CrossbuckPluginOptions` | `crossbuck()` の引数 |
