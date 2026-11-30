import { expect, test } from "@playwright/test";
import { nearestTurn } from "../../lib/pack/rig";

// A drag-turn's landing may aim at any whole turn; a move that cuts it short
// starts from the nearest equivalent value so it never unwinds extra turns.
test.describe("nearestTurn", () => {
  test("a flip two and a half half-turns along lands near its target", () => {
    expect(nearestTurn(2.7, 1, 2)).toBeCloseTo(0.7);
    expect(nearestTurn(3.9, 1, 2)).toBeCloseTo(1.9);
    expect(nearestTurn(-1.2, 0, 2)).toBeCloseTo(0.8);
  });

  test("values already in range are unchanged", () => {
    expect(nearestTurn(0.3, 0, 2)).toBeCloseTo(0.3);
    expect(nearestTurn(1, 1, 2)).toBeCloseTo(1);
  });

  test("a grab past a full turn folds back by whole turns", () => {
    expect(nearestTurn(2 * Math.PI + 0.4, 0, 2 * Math.PI)).toBeCloseTo(0.4);
    expect(nearestTurn(-2 * Math.PI - 0.4, 0, 2 * Math.PI)).toBeCloseTo(-0.4);
  });

  test("the result is always the same pose (whole periods apart)", () => {
    for (const [v, t, p] of [
      [5.3, 0, 2],
      [-7.1, 1, 2],
      [9.4, 0, 2 * Math.PI],
    ]) {
      const k = (v - nearestTurn(v, t, p)) / p;
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-9);
      expect(Math.abs(nearestTurn(v, t, p) - t)).toBeLessThanOrEqual(p / 2 + 1e-9);
    }
  });
});
