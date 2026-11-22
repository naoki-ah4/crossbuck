type Segment = { readonly kind: "static"; readonly value: string } | { readonly kind: "dynamic"; readonly name: string }

export type Route<T> = {
  readonly pageKey: string
  readonly segments: readonly Segment[]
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

const toSegment = (segment: string): Segment => {
  const name = dynamicSegmentPattern.exec(segment)?.[1]
  return name ? { kind: "dynamic", name } : { kind: "static", value: segment }
}

const splitPathname = (pathname: string): string[] => pathname.replace(/^\//, "").replace(/\/$/, "").split("/")

const toRequestSegments = (pathname: string): string[] =>
  pathname === "/" ? [] : splitPathname(pathname).map((segment) => decodeURIComponent(segment))

export const createRoute = <T>(pageKey: string, value: T): Route<T> => {
  const pathname = pageKeyToPathname(pageKey)
  const segments = pathname === "/" ? [] : splitPathname(pathname).map(toSegment)
  return { pageKey, segments, value }
}

const segmentRank = (segment: Segment): number => (segment.kind === "static" ? 0 : 1)

const compareRoutes = <T>(a: Route<T>, b: Route<T>): number => {
  const firstDifference = a.segments
    .map((segment, index) => {
      const other = b.segments[index]
      return other ? segmentRank(segment) - segmentRank(other) : 0
    })
    .find((difference) => difference !== 0)
  return firstDifference ?? a.segments.length - b.segments.length
}

const routeShape = <T>(route: Route<T>): string =>
  route.segments.map((segment) => (segment.kind === "static" ? segment.value : "[]")).join("/")

const assertNoConflicts = <T>(routes: readonly Route<T>[]): void => {
  const routesByShape = routes.reduce(
    (groups, route) => groups.set(routeShape(route), [...(groups.get(routeShape(route)) ?? []), route]),
    new Map<string, Route<T>[]>(),
  )
  const conflicts = [...routesByShape.values()].filter((group) => group.length > 1)
  if (conflicts.length > 0) {
    const descriptions = conflicts.map((group) => group.map((route) => route.pageKey).join(" and "))
    throw new Error(`Multiple pages handle the same URL: ${descriptions.join(", ")}`)
  }
}

const matchRoute = <T>(route: Route<T>, requestSegments: readonly string[]): RouteMatch<T> | undefined => {
  if (route.segments.length !== requestSegments.length) {
    return undefined
  }
  const params: Record<string, string> = {}
  for (const [index, segment] of route.segments.entries()) {
    const requestSegment = requestSegments[index] ?? ""
    if (segment.kind === "dynamic") {
      params[segment.name] = requestSegment
    } else if (segment.value !== requestSegment) {
      return undefined
    }
  }
  return { value: route.value, params }
}

export const createRouter = <T>(routes: readonly Route<T>[]) => {
  assertNoConflicts(routes)
  const routesInPriorityOrder = routes.toSorted(compareRoutes)
  return (pathname: string): RouteMatch<T> | undefined => {
    const requestSegments = toRequestSegments(pathname)
    if (requestSegments.includes("")) {
      return undefined
    }
    for (const route of routesInPriorityOrder) {
      const match = matchRoute(route, requestSegments)
      if (match) {
        return match
      }
    }
    return undefined
  }
}
