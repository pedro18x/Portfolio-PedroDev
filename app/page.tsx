import { PackExperience } from "@/components/pack/pack-experience";
import { getContributions } from "@/lib/github";
import { toSnapshot } from "@/lib/pack/github-card";

/** Regenerated hourly; the GitHub snapshot rides along as public data. */
export const revalidate = 3600;

/**
 * The homepage is the pack: a sealed foil booster that opens into five
 * cards about Pedro. Everything readable is real HTML; the scene is optional.
 */
export default async function Home() {
  const github = toSnapshot(await getContributions());
  return <PackExperience github={github} />;
}
