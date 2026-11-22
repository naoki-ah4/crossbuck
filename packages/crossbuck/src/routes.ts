type Segment =
  | { readonly kind: "static"; readonly value: string }
  | { readonly kind: "dynamic"; readonly name: string }
  | { readonly kind: "catchAll"; readonly name: string }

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

const catchAllSegmentPattern = /^\[\.\.\.(.+)\]$/

const toRootPrefix = (root: string): string => (root.endsWith("/") ? root : `${root}/`)

/** rootの下にあるキーか */
export const isRouteKey = (key: string, root: string): boolean => key.startsWith(toRootPrefix(root))

export const pageKeyToPathname = (key: string, root: string): string => {
  const path = key
    .slice(toRootPrefix(root).length - 1)
    .replace(/\.[jt]sx?$/, "")
    .replace(/\/index$/, "")
  return path === "" ? "/" : path
}

const toSegment = (segment: string): Segment => {
  const catchAllName = catchAllSegmentPattern.exec(segment)?.[1]
  if (catchAllName) {
    return { kind: "catchAll", name: catchAllName }
  }
  const name = dynamicSegmentPattern.exec(segment)?.[1]
  return name ? { kind: "dynamic", name } : { kind: "static", value: segment }
}

const splitPathname = (pathname: string): string[] => pathname.replace(/^\//, "").replace(/\/$/, "").split("/")

const toRequestSegments = (pathname: string): string[] =>
  pathname === "/" ? [] : splitPathname(pathname).map((segment) => decodeURIComponent(segment))

export const createRoute = <T>(pageKey: string, root: string, value: T): Route<T> => {
  const pathname = pageKeyToPathname(pageKey, root)
  const segments = pathname === "/" ? [] : splitPathname(pathname).map(toSegment)
  if (segments.slice(0, -1).some((segment) => segment.kind === "catchAll")) {
    throw new Error(`A catch-all segment must be the last segment: ${pageKey}`)
  }
  return { pageKey, segments, value }
}

const segmentRanks = { static: 0, dynamic: 1, catchAll: 2 } satisfies Record<Segment["kind"], number>

const segmentRank = (segment: Segment): number => segmentRanks[segment.kind]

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
  route.segments
    .map((segment) => (segment.kind === "static" ? segment.value : segment.kind === "dynamic" ? "[]" : "[...]"))
    .join("/")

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

const endsWithCatchAll = <T>(route: Route<T>): boolean => route.segments.at(-1)?.kind === "catchAll"

const matchesLength = <T>(route: Route<T>, requestSegments: readonly string[]): boolean =>
  endsWithCatchAll(route)
    ? requestSegments.length >= route.segments.length
    : requestSegments.length === route.segments.length

const matchRoute = <T>(route: Route<T>, requestSegments: readonly string[]): RouteMatch<T> | undefined => {
  if (!matchesLength(route, requestSegments)) {
    return undefined
  }
  const params: Record<string, string> = {}
  for (const [index, segment] of route.segments.entries()) {
    const requestSegment = requestSegments[index] ?? ""
    if (segment.kind === "catchAll") {
      params[segment.name] = requestSegments.slice(index).join("/")
    } else if (segment.kind === "dynamic") {
      if (requestSegment === "") {
        return undefined
      }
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
    for (const route of routesInPriorityOrder) {
      const match = matchRoute(route, requestSegments)
      if (match) {
        return match
      }
    }
    return undefined
  }
}
