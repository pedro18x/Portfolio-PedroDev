import { expect, test } from "@playwright/test";
import { handPose, worldPerPx } from "../../lib/pack/layout";
import { CARD } from "../../lib/pack/tunables";

/** The focused card's height on screen in CSS px (it sits at z = 0). */
const focusedPx = (width: number, height: number) => {
  const vp = { width, height };
  return (handPose(vp, 2, 2).s * CARD.height) / worldPerPx(vp);
};

test.describe("phone hand", () => {
  test("a short phone screen keeps the focused card clear of the status line and the row", () => {
    expect(focusedPx(375, 500)).toBeLessThanOrEqual(285 + 0.5);
  });

  test("a regular phone gives the focused card the room between the status line and the controls", () => {
    // A short page (an in-app browser): 70 px above the card, 153 + 22 below.
    expect(focusedPx(390, 600)).toBeCloseTo(600 - 70 - 153 - 22, 0);
    // A tall page is bound by the width: 76% of it, so the fan shows either side.
    expect(focusedPx(390, 844)).toBeCloseTo(390 * 0.76 * (CARD.height / CARD.width), 0);
  });

  test("the fan is one shape: a card half way between two places is half way between their poses", () => {
    const vp = { width: 390, height: 664 };
    const a = handPose(vp, 3, 2);
    const b = handPose(vp, 3, 3);
    const mid = handPose(vp, 3, 2.5);
    expect(mid.rz).toBeCloseTo((a.rz + b.rz) / 2, 5);
    expect(mid.s).toBeCloseTo((a.s + b.s) / 2, 5);
    // No two cards ever share a depth, so none shows through another.
    for (const f of [0, 0.5, 1.5, 2, 2.5, 3.5, 4]) {
      const zs = [0, 1, 2, 3, 4].map((i) => handPose(vp, i, f).z);
      expect(new Set(zs.map((z) => z.toFixed(4))).size).toBe(5);
    }
  });

  test("a neighbour's feet stay behind the focused card: only its top fans out", () => {
    const vp = { width: 390, height: 664 };
    const wpp = worldPerPx(vp);
    const me = handPose(vp, 2, 2);
    const next = handPose(vp, 3, 2);
    const half = (p: typeof me) => (p.s * CARD.width) / 2;
    const tall = (p: typeof me) => (p.s * CARD.height) / 2;
    // The neighbour's outer bottom corner, turned by its lean.
    const footX = next.x + half(next) * Math.cos(next.rz) + tall(next) * Math.sin(next.rz);
    const topX = next.x + half(next) * Math.cos(next.rz) - tall(next) * Math.sin(next.rz);
    expect(footX).toBeLessThan(me.x + half(me));
    expect((topX - (me.x + half(me))) / wpp).toBeGreaterThan(30);
  });
});
