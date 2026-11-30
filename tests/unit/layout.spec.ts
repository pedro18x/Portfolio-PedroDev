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

  test("a regular phone keeps its 300 px card", () => {
    expect(focusedPx(390, 844)).toBeCloseTo(300, 0);
  });
});
