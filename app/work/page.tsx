import type { Metadata } from "next";
import { PackExperience } from "@/components/pack/pack-experience";
import { getContributions } from "@/lib/github";
import { toSnapshot } from "@/lib/pack/github-card";
import { site } from "@/lib/content";
import { cards } from "@/lib/cards";
import { shareMetadata } from "@/lib/share";

/** The page's own lede: the Work card's intro, as the page shows it. */
const workCard = cards.find((card) => card.detailRoute === "/work");
const description = workCard?.pageIntro?.join(" ") ?? site.description;

/** A shared /work link previews as this page, not the home page. */
export const metadata: Metadata = {
  title: "Work",
  description,
  ...shareMetadata(`Work | ${site.name}`, "/work", description),
};

/** The Selected work card, already unfolded into its page. */
/** Regenerated hourly; the GitHub snapshot rides along as public data. */
export const revalidate = 3600;

export default async function WorkPage() {
  const github = toSnapshot(await getContributions());
  return <PackExperience initialRoute="/work" github={github} />;
}
