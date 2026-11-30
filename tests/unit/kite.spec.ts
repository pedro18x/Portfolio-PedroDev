import { expect, test } from "@playwright/test";
import {
  CARD_H,
  CARD_W,
  createKite,
  HAND,
  HOME,
  launchKite,
  loopKite,
  onSail,
  skyAt,
  stepKite,
  type Kite,
  type KiteInput,
} from "../../lib/pack/kite";

const free: KiteInput = { lead: null, sway: 0 };
const lead = (x: number, y: number): KiteInput => ({ lead: { x, y }, sway: 0 });
const away = (k: Kite, p: { x: number; y: number }) => Math.hypot(k.x - p.x, k.y - p.y);
/** Flies for a while at a frame rate, looking at every frame. */
function fly(k: Kite, input: KiteInput, seconds: number, fps = 60, each?: () => void): void {
  for (let i = 0; i < seconds * fps; i++) {
    stepKite(k, input, 1 / fps);
    each?.();
  }
}

test.describe("the kite", () => {
  test("stands near home on its own, never quite still", () => {
    const k = createKite();
    expect(away(k, HOME)).toBeLessThan(40);
    let far = 0;
    let moved = 0;
    let x = k.x;
    fly(k, free, 40, 60, () => {
      far = Math.max(far, away(k, HOME));
      moved += Math.abs(k.x - x);
      x = k.x;
    });
    expect(far).toBeLessThan(75);
    expect(moved).toBeGreaterThan(150);
  });

  test("is led to the pointer, and goes home once let go", () => {
    for (const [x, y] of [
      [110, 320],
      [420, 560],
      [300, 280],
      [200, 600],
    ]) {
      const k = createKite();
      fly(k, lead(x, y), 0.7);
      expect(away(k, { x, y }), `led to ${x}, ${y}`).toBeLessThan(60);
      fly(k, lead(x, y), 1.8);
      expect(away(k, { x, y }), `held at ${x}, ${y}`).toBeLessThan(26);
      fly(k, free, 5);
      expect(away(k, HOME), `home from ${x}, ${y}`).toBeLessThan(75);
    }
  });

  test("stays over the card, and its line and tail hold, however it is thrown about", () => {
    const k = createKite();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let input = free;
    let t = 0;
    let stretch = 0;
    let link = 0;
    let out = 0;
    fly(k, input, 60, 60, () => {
      if (++t % 14 === 0) {
        input = lead(rnd() * CARD_W, 220 + rnd() * (CARD_H - 220));
        input.sway = (rnd() - 0.5) * 6.8;
        if (rnd() < 0.2) loopKite(k);
        if (rnd() < 0.04) launchKite(k);
      }
      stepKite(k, input, 1 / 60);
      expect(Number.isFinite(k.x + k.y + k.a + k.full)).toBe(true);
      if (!k.loop) stretch = Math.max(stretch, Math.hypot(k.x - HAND.x, k.y - HAND.y) - k.length);
      for (let i = 1; i < k.tail.length; i++) {
        const [a, b] = [k.tail[i - 1], k.tail[i]];
        link = Math.max(link, Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 10.5));
        out = Math.max(out, -b.x, b.x - CARD_W, b.y - CARD_H);
      }
      out = Math.max(out, 20 - k.x, k.x - CARD_W + 20, 220 - k.y, k.y - CARD_H + 20);
    });
    expect(stretch).toBeLessThan(40);
    expect(link).toBeLessThan(6);
    expect(out).toBeLessThan(8);
  });

  test("flies the same at any frame rate", () => {
    const at = (fps: number) => {
      const k = createKite();
      fly(k, lead(140, 330), 0.5, fps);
      fly(k, free, 1, fps);
      return k;
    };
    const [a, b, c] = [at(30), at(60), at(120)];
    expect(away(a, b)).toBeLessThan(6);
    expect(away(b, c)).toBeLessThan(6);
  });

  test("a loop goes once round and comes back to where it began", () => {
    const k = createKite();
    const from = { x: k.x, y: k.y };
    let turned = 0;
    let bearing = Math.atan2(k.vy, k.vx);
    expect(loopKite(k)).toBe(true);
    bearing = Math.atan2(k.vy, k.vx);
    expect(loopKite(k)).toBe(false);
    while (k.loop) {
      stepKite(k, free, 1 / 120);
      const now = Math.atan2(k.vy, k.vx);
      let d = now - bearing;
      d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
      turned += d;
      bearing = now;
    }
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 1.9);
    expect(away(k, from)).toBeLessThan(60);
  });

  test("thrown up from the hands, it climbs to home", () => {
    const k = createKite();
    launchKite(k);
    expect(Math.hypot(k.x - HAND.x, k.y - HAND.y)).toBeLessThan(80);
    fly(k, free, 2.5);
    expect(away(k, HOME)).toBeLessThan(60);
  });

  test("the sky is the reverse below its text; a finger reaches the sail", () => {
    expect(skyAt(0.5, 0.9)).toBeNull();
    expect(skyAt(0.5, 0.5)).toEqual({ x: CARD_W / 2, y: CARD_H / 2 });
    const k = createKite();
    expect(onSail(k, { x: k.x + 30, y: k.y - 20 })).toBe(true);
    expect(onSail(k, { x: k.x - 120, y: k.y })).toBe(false);
  });
});
