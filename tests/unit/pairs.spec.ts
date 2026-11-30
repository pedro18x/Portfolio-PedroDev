import { expect, test } from "@playwright/test";
import {
  closeAll,
  closeTiles,
  dealPairs,
  faceUp,
  pairsDone,
  pairsLine,
  tileAt,
  tileRect,
  turnTile,
  type Pairs,
} from "../../lib/pack/pairs";

/** A deck in order: tiles 0 and 6 match, 1 and 7, and so on. */
const ordered: Pairs = {
  deck: [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5],
  open: [],
  won: Array(12).fill(false),
  turns: 0,
};

test.describe("find the pairs", () => {
  test("a deal is twelve face-down tiles, every picture twice", () => {
    for (const seed of [0, 0.37, 0.999]) {
      const p = dealPairs(() => seed);
      expect([...p.deck].sort()).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
      expect(p.deck.some((_, i) => faceUp(p, i))).toBe(false);
    }
  });

  test("a match stays up; a miss stays until it closes or a third tile turns", () => {
    let p = turnTile(turnTile(ordered, 0), 6);
    expect([p.turns, p.won[0], p.won[6], p.open.length]).toEqual([1, true, true, 0]);
    p = turnTile(turnTile(p, 1), 2);
    expect([p.turns, faceUp(p, 1), faceUp(p, 2)]).toEqual([2, true, true]);
    expect(faceUp(closeTiles(p), 1)).toBe(false);
    p = turnTile(p, 3);
    expect([faceUp(p, 1), faceUp(p, 2), faceUp(p, 3), p.turns]).toEqual([false, false, true, 2]);
  });

  test("a tile already up, found or off the grid does nothing", () => {
    const one = turnTile(ordered, 4);
    expect(turnTile(one, 4)).toBe(one);
    const found = turnTile(turnTile(ordered, 0), 6);
    expect(turnTile(found, 0)).toBe(found);
    expect(turnTile(ordered, 12)).toBe(ordered);
    // One open tile is a turn in progress: nothing to close.
    expect(closeTiles(one)).toBe(one);
  });

  test("the line counts turns and says when all six are found", () => {
    expect(pairsLine(ordered)).toBe("Find the pairs");
    let p = ordered;
    for (let k = 0; k < 6; k++) p = turnTile(turnTile(p, k), k + 6);
    expect(pairsDone(p)).toBe(true);
    expect(pairsLine(p)).toBe("All six in 6 turns");
    expect(pairsDone(closeAll(p))).toBe(false);
    expect(pairsLine(turnTile(turnTile(ordered, 0), 1))).toBe("1 turn");
  });

  test("every tile's own centre hits that tile; gaps hit none; the grid stays on the card", () => {
    for (let i = 0; i < 12; i++) {
      const r = tileRect(i);
      expect(tileAt(r.x, 1 - r.y)).toBe(i);
      expect(r.x - r.w / 2).toBeGreaterThan(0.07);
      expect(r.x + r.w / 2).toBeLessThan(0.93);
      expect(r.y + r.h / 2).toBeLessThan(0.95);
    }
    const a = tileRect(0);
    const b = tileRect(1);
    expect(tileAt((a.x + a.w / 2 + b.x - b.w / 2) / 2, 1 - a.y)).toBe(-1);
    expect(tileAt(0.5, 0.95)).toBe(null);
    expect(tileAt(0.02, 0.4)).toBe(null);
  });
});
