import type { Metadata } from "next";
import { site } from "@/lib/content";
import { shareMetadata } from "@/lib/share";
import { Postcard } from "./postcard";
import "./postcard.css";

const title = "Draw with the kite";
const description = "Watch the kite draw over the bay, then send a flight of your own.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/postcard" },
  ...shareMetadata(
    title,
    new URL("/postcard", site.url).href,
    description,
    "/kite/flight.jpg",
    "A flight for you. A yellow kite loops above Pedro and the lighthouse.",
  ),
};

export default function PostcardPage() {
  return (
    <>
      <link rel="preload" as="image" href="/kite/coast.webp" fetchPriority="high" />
      <link rel="preload" as="image" href="/kite/beacon.webp" fetchPriority="high" />
      <Postcard />
    </>
  );
}
