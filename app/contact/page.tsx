import type { Metadata } from "next";
import { PackExperience } from "@/components/pack/pack-experience";
import { getContributions } from "@/lib/github";
import { toSnapshot } from "@/lib/pack/github-card";

export const metadata: Metadata = { title: "Contact" };

/** The Pedro Ernesto card, already unfolded into the contact page. */
/** Regenerated hourly; the GitHub snapshot rides along as public data. */
export const revalidate = 3600;

export default async function ContactPage() {
  const github = toSnapshot(await getContributions());
  return <PackExperience initialRoute="/contact" github={github} />;
}
