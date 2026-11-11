/** The collection is the homepage. */
export const HOME_ROUTE = "/";

export type DetailRoute = "/work" | "/contact";

export const DETAIL_ROUTES: DetailRoute[] = ["/work", "/contact"];

export const isDetailRoute = (p: string | null): p is DetailRoute =>
  p === "/work" || p === "/contact";
