import type { Metadata } from "next";
import { PackExperience } from "@/components/pack/pack-experience";
import { getContributions } from "@/lib/github";
import { toSnapshot } from "@/lib/pack/github-card";
import { site } from "@/lib/content";
import { shareMetadata } from "@/lib/share";

/** The page's own heading and lede. */
const description = `Write to me. I read everything and reply from ${site.email}.`;

/** A shared /contact link previews as this page, not the home page. */
export const metadata: Metadata = {
  title: "Contact",
  description,
  ...shareMetadata(`Contact | ${site.name}`, "/contact", description),
};

/** The Pedro Ernesto card, already unfolded into the contact page. */
/** Regenerated hourly; the GitHub snapshot rides along as public data. */
export const revalidate = 3600;

export default async function ContactPage() {
  const github = toSnapshot(await getContributions());
  return <PackExperience initialRoute="/contact" github={github} />;
}
