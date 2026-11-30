/**
 * The hand card a pointer event belongs to, from the hit regions it crosses
 * (`userData.handIndex`, nearest first): the lifted card while the ray still
 * crosses it, else the nearest. A lifted card keeps its whole face: the card
 * on its right has slid off it, and the strip that uncovered is the lifted
 * card's to point at, not the neighbour's that used to cover it. Pure (typed
 * on the shape of a fiber event's intersections) so it can be unit tested.
 */
export interface HandHit {
  object: { userData: Record<string, unknown> };
}

export function handOwner(
  e: { intersections: readonly HandHit[] },
  lifted: number | null,
): number | null {
  let nearest: number | null = null;
  for (const hit of e.intersections) {
    const k: unknown = hit.object.userData.handIndex;
    if (typeof k !== "number") continue;
    if (k === lifted) return k;
    if (nearest === null) nearest = k;
  }
  return nearest;
}
