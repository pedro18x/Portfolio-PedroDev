import { expect, test } from "@playwright/test";
import { handOwner, type HandHit } from "../../lib/pack/hand-owner";

/** Hit regions as a ray crosses them, nearest first. */
const hits = (...indices: (number | null)[]): { intersections: HandHit[] } => ({
  intersections: indices.map((k) => ({ object: { userData: k === null ? {} : { handIndex: k } } })),
});

// The hover arbitration plans 004 to 007 built: guarded here because the e2e
// hover spec runs only by hand.
test.describe("handOwner", () => {
  test("the nearest hand region owns the pointer", () => {
    expect(handOwner(hits(3, 2), null)).toBe(3);
  });

  test("a lifted card keeps its whole face while the ray still crosses it", () => {
    expect(handOwner(hits(3, 2), 2)).toBe(2);
  });

  test("once the ray leaves the lifted card, the nearest takes over", () => {
    expect(handOwner(hits(4, 3), 2)).toBe(4);
  });

  test("regions that are not hand cards are skipped; none hit means no owner", () => {
    expect(handOwner(hits(null, 1), null)).toBe(1);
    expect(handOwner(hits(null), null)).toBeNull();
    expect(handOwner(hits(), 0)).toBeNull();
  });

  test("a leave from the card that is lifted hands over to the nearest other card", () => {
    // onHandLeave(i) asks handOwner(e, i): i is no longer crossed.
    expect(handOwner(hits(1), 2)).toBe(1);
  });
});
