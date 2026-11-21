export type Route<T> = {
  readonly segments: readonly string[]
  readonly dynamicSegmentCount: number
  readonly value: T
}

export type RouteMatch<T> = {
  readonly value: T
  readonly params: Record<string, string>
}

const dynamicSegmentPattern = /^\[(.+)\]$/

export const pageKeyToPathname = (key: string): string => {
  const path = key
    .replace(/^\/pages/, "")
    .replace(/\.[jt]sx?$/, "")
    .replace(/\/index$/, "")
  return path === "" ? "/" : path
}

const toSegments = (pathname: string): string[] => pathname.split("/").filter((segment) => segment !== "")

export const createRoute = <T>(pathname: string, value: T): Route<T> => {
  const segments = toSegments(pathname)
  const dynamicSegmentCount = segments.filter((segment) => dynamicSegmentPattern.test(segment)).length
  return { segments, dynamicSegmentCount, value }
}

const matchRoute = <T>(route: Route<T>, requestSegments: readonly string[]): RouteMatch<T> | undefined => {
  if (route.segments.length !== requestSegments.length) {
    return undefined
  }
  const params: Record<string, string> = {}
  for (const [index, segment] of route.segments.entries()) {
    const requestSegment = requestSegments[index] ?? ""
    const paramName = dynamicSegmentPattern.exec(segment)?.[1]
    if (paramName) {
      params[paramName] = decodeURIComponent(requestSegment)
    } else if (segment !== requestSegment) {
      return undefined
    }
  }
  return { value: route.value, params }
}

export const createRouter = <T>(routes: readonly Route<T>[]) => {
  const routesWithStaticFirst = routes.toSorted((a, b) => a.dynamicSegmentCount - b.dynamicSegmentCount)
  return (pathname: string): RouteMatch<T> | undefined => {
    const requestSegments = toSegments(pathname)
    for (const route of routesWithStaticFirst) {
      const match = matchRoute(route, requestSegments)
      if (match) {
        return match
      }
    }
    return undefined
  }
}
