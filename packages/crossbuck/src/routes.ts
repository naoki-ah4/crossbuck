type Segment =
  | { readonly kind: "static"; readonly value: string }
  | { readonly kind: "dynamic"; readonly name: string }
  | { readonly kind: "catchAll"; readonly name: string };

export type Route<T> = {
  readonly pageKey: string;
  readonly segments: readonly Segment[];
  readonly value: T;
};

const dynamicSegmentPattern = /^\[(.+)\]$/;

const catchAllSegmentPattern = /^\[\.\.\.(.+)\]$/;

const toRootPrefix = (root: string): string => (root.endsWith("/") ? root : `${root}/`);

/** rootの下にあるキーか */
export const isRouteKey = (key: string, root: string): boolean => key.startsWith(toRootPrefix(root));

export const pageKeyToPathname = (key: string, root: string): string => {
  const path = key
    .slice(toRootPrefix(root).length - 1)
    .replace(/\.[jt]sx?$/, "")
    .replace(/\/index$/, "");
  return path === "" ? "/" : path;
};

const toSegment = (segment: string): Segment => {
  const catchAllName = catchAllSegmentPattern.exec(segment)?.[1];
  if (catchAllName) {
    return { kind: "catchAll", name: catchAllName };
  }
  const name = dynamicSegmentPattern.exec(segment)?.[1];
  return name ? { kind: "dynamic", name } : { kind: "static", value: segment };
};

const splitPathname = (pathname: string): string[] => pathname.replace(/^\//, "").split("/");

const isSpecialInHono = (segment: Segment): boolean =>
  segment.kind === "static" && (segment.value.includes("*") || segment.value.startsWith(":"));

export const createRoute = <T>(pageKey: string, root: string, value: T): Route<T> => {
  const pathname = pageKeyToPathname(pageKey, root);
  const segments = pathname === "/" ? [] : splitPathname(pathname).map(toSegment);
  if (segments.slice(0, -1).some((segment) => segment.kind === "catchAll")) {
    throw new Error(`A catch-all segment must be the last segment: ${pageKey}`);
  }
  if (segments.some(isSpecialInHono)) {
    throw new Error(`A page path cannot contain "*" or a segment starting with ":": ${pageKey}`);
  }
  return { pageKey, segments, value };
};

const segmentRanks = { static: 0, dynamic: 1, catchAll: 2 } satisfies Record<Segment["kind"], number>;

const segmentRank = (segment: Segment): number => segmentRanks[segment.kind];

const compareRoutes = <T>(a: Route<T>, b: Route<T>): number => {
  const firstDifference = a.segments
    .map((segment, index) => {
      const other = b.segments[index];
      return other ? segmentRank(segment) - segmentRank(other) : 0;
    })
    .find((difference) => difference !== 0);
  return firstDifference ?? a.segments.length - b.segments.length;
};

const routeShape = <T>(route: Route<T>): string =>
  route.segments
    .map((segment) => (segment.kind === "static" ? segment.value : segment.kind === "dynamic" ? "[]" : "[...]"))
    .join("/");

const assertNoConflicts = <T>(routes: readonly Route<T>[]): void => {
  const routesByShape = routes.reduce(
    (groups, route) => groups.set(routeShape(route), [...(groups.get(routeShape(route)) ?? []), route]),
    new Map<string, Route<T>[]>(),
  );
  const conflicts = [...routesByShape.values()].filter((group) => group.length > 1);
  if (conflicts.length > 0) {
    const descriptions = conflicts.map((group) => group.map((route) => route.pageKey).join(" and "));
    throw new Error(`Multiple pages handle the same URL: ${descriptions.join(", ")}`);
  }
};

const toRoutePath = <T>(route: Route<T>): string =>
  `/${route.segments
    .map((segment, index) =>
      segment.kind === "static" ? segment.value : segment.kind === "dynamic" ? `:p${index}` : `:p${index}{.+}`,
    )
    .join("/")}`;

/** Honoに登録するパス。末尾の/を無視するため、/を付けたパスも返す */
export const toRoutePaths = <T>(route: Route<T>): string[] => {
  const path = toRoutePath(route);
  if (route.segments.length === 0) {
    // "/"はapp.route("/blog")で"/blog"になるため、"/blog/"には空文字だけに一致するパラメーターで一致させる
    return [path, "/:p0{(?:)}"];
  }
  return route.segments.at(-1)?.kind === "catchAll" ? [path] : [path, `${path}/`];
};

/** Honoのparamsを、ページのパラメーター名に戻す */
export const toParams = <T>(
  route: Route<T>,
  routeParams: Record<string, string>,
  path: string,
): Record<string, string> =>
  Object.fromEntries(
    route.segments.flatMap((segment, index) => {
      const value = routeParams[`p${index}`] ?? "";
      if (segment.kind === "static") {
        return [];
      }
      return [[segment.name, segment.kind === "catchAll" && path.endsWith("/") ? value.slice(0, -1) : value]];
    }),
  );

/** ページの重なりを検査し、優先順位(静的 > [id] > [...slug])の順に並べる */
export const sortRoutes = <T>(routes: readonly Route<T>[]): Route<T>[] => {
  assertNoConflicts(routes);
  return routes.toSorted(compareRoutes);
};
