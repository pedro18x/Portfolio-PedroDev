import { site } from "@/lib/content";

/** The collection is the homepage. */
export const HOME_ROUTE = "/";

export type DetailRoute = "/work" | "/contact";

export const isDetailRoute = (p: string | null): p is DetailRoute =>
  p === "/work" || p === "/contact";

/**
 * The tab title for what is on screen, the same words the server gives each
 * route (the layout's default and its "%s | name" template): a client-side
 * unfold, refold or page swap changes the address without a new document.
 */
export function pageTitle(route: DetailRoute | null): string {
  if (route === "/work") return `Work | ${site.name}`;
  if (route === "/contact") return `Contact | ${site.name}`;
  return `${site.name} | ${site.role}`;
}
