import type { MetadataRoute } from "next";
import { site } from "@/lib/content";

/** Served at /sitemap.xml: the site's three pages, as absolute addresses on site.url. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/work", "/contact"].map((path) => ({ url: new URL(path, site.url).toString() }));
}
