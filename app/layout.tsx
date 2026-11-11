import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { site } from "@/lib/content";
import { cn } from "@/lib/utils";

const title = `${site.name} | ${site.role}`;

/** The share card. A new path (not /og-image.png) so cached link previews refresh. */
const shareImage = "/og-pack.png";
const shareAlt = `The name ${site.name} and the words ${site.role} beside a sealed card pack.`;

/**
 * Metadados para SEO e compartilhamento em redes sociais.
 * O favicon vem de `app/icon.svg` (convenção do App Router).
 */
export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    template: `%s | ${site.name}`,
    default: title,
  },
  description: site.description,
  openGraph: {
    title,
    description: site.description,
    url: site.url,
    siteName: site.name,
    images: [{ url: shareImage, width: 1200, height: 630, alt: shareAlt }],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description: site.description,
    images: [{ url: shareImage, alt: shareAlt }],
  },
};

/**
 * Layout raiz da aplicação.
 * @param {object} props - As propriedades do componente.
 * @param {React.ReactNode} props.children - As páginas a serem renderizadas.
 */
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
        {/* Before the first paint: a direct card link or an already opened
            session must not show the sealed pack's poster at all. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(/[?&]card=/.test(location.search)||sessionStorage.getItem('pack-opened')==='1')document.documentElement.dataset.packSkip='1'}catch(e){}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
