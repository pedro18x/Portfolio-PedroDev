import type { MetadataRoute } from "next";
import { site } from "@/lib/content";

/** Served at /robots.txt: everything may be crawled, and the sitemap says what there is. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL("/sitemap.xml", site.url).toString(),
  };
}
