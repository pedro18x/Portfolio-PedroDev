import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { site } from "@/lib/content";
import { shareMetadata } from "@/lib/share";
import { cn } from "@/lib/utils";

// Keep the full Latin repertoire and every weight used by the cards and pages.
const GeistSans = localFont({
  src: "./fonts/Geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "400 900",
});

const GeistMono = localFont({
  src: "./fonts/GeistMono-latin.woff2",
  variable: "--font-geist-mono",
  adjustFontFallback: false,
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Roboto Mono",
    "Menlo",
    "Monaco",
    "Liberation Mono",
    "DejaVu Sans Mono",
    "Courier New",
    "monospace",
  ],
  weight: "400 900",
});

const title = `${site.name} | ${site.role}`;

/**
 * Metadata for search engines and link previews. The favicon comes from
 * `app/icon.svg` and the Apple touch icon from `app/apple-icon.png` (App
 * Router conventions). The share card is in lib/share.ts, which /work and
 * /contact use too.
 */
export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    template: `%s | ${site.name}`,
    default: title,
  },
  description: site.description,
  ...shareMetadata(title, site.url),
};

/** The browser's own chrome (address bar, status bar) in the pages' paper. */
export const viewport: Viewport = {
  themeColor: "#f7f8f3",
};

/**
 * Which Pedro Ernesto this is, for search engines: schema.org Person. No
 * email here; the contact page has it.
 */
const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: site.name,
  jobTitle: site.role,
  url: site.url,
  sameAs: [site.github, site.linkedin],
  address: { "@type": "PostalAddress", addressCountry: "BR" },
};

/**
 * Without JavaScript the home page reads as its plain list: the list is in
 * the HTML already (sr-only), while the sealed pack's poster and the controls
 * under it need the scene. Scoped to the poster's siblings, so only the home
 * page changes; /work and /contact render their own pages without it.
 * Tailwind's sr-only clips with clip-path, so that is undone too.
 */
const NO_SCRIPT_CSS =
  ".pack-poster~[data-pack-list]{position:relative;width:auto;height:auto;margin:0;padding:0;overflow:visible;clip:auto;clip-path:none;white-space:normal;color:#272a29;min-height:100svh}" +
  ".pack-poster,.pack-poster~.pack-hud,.pack-status,.pack-page button,.pack-page form{display:none}";

/** The app's root layout: every page renders inside it. */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // The inline script below marks <html> before hydration by design, so the
  // attribute it adds is not a mismatch worth a warning.
  return (
    <html
      lang="en"
      className={cn("font-sans", GeistSans.variable, GeistMono.variable)}
      suppressHydrationWarning
    >
      <body className="text-base leading-[1.6]">
        <noscript>
          <style dangerouslySetInnerHTML={{ __html: NO_SCRIPT_CSS }} />
        </noscript>
        {/* Before the first paint: a direct card link or an already opened
            session must not show the sealed pack's poster at all. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(/[?&](card=|return=kite)/.test(location.search)||sessionStorage.getItem('pack-opened')==='1')document.documentElement.dataset.packSkip='1'}catch(e){}",
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }}
        />
        {children}
      </body>
    </html>
  );
}
