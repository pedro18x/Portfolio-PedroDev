/**
 * How a card bends. Paper does not stretch, so a card only ever bends along
 * one direction at a time (a cylinder, never a dome): the bend here is a
 * height that depends on a single coordinate across the card, whatever the
 * card is doing.
 *
 * What bends it is its own turning. A point of a turning card moves at its
 * distance from the axis times the rate; the card's far edges trail that
 * motion and the middle leads, so a turn draws the card into a shallow S
 * about its axis. The rate is followed through a critical spring: the bend
 * builds over the first frames of a turn, and lets go over a quarter of a
 * second after the card has landed, without ringing. Pure numbers, no three.
 */
import { CARD, FLEX } from "./tunables";

const HW = CARD.width / 2;
const HH = CARD.height / 2;

/** The turning a card's bend follows, in its own frame: a rate and that rate's own speed. */
export interface Flex {
  /** Rate at which a point's height off the card changes per cm along x and along y (radians per second). */
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export const flex = (): Flex => ({ x: 0, y: 0, vx: 0, vy: 0 });

/**
 * Follows the turning (`tx`, `ty`) for `dt` seconds: the exact step of a
 * critically damped spring, so it is the same at 60 and at 120 Hz and stable
 * on a slow frame. True while there is still bend to draw.
 */
export function stepFlex(f: Flex, tx: number, ty: number, dt: number, rate = FLEX.rate): boolean {
  const e = Math.exp(-rate * dt);
  const cx = f.x - tx;
  const dx = f.vx + rate * cx;
  f.x = tx + (cx + dx * dt) * e;
  f.vx = (dx - rate * (cx + dx * dt)) * e;
  const cy = f.y - ty;
  const dy = f.vy + rate * cy;
  f.y = ty + (cy + dy * dt) * e;
  f.vy = (dy - rate * (cy + dy * dt)) * e;
  return (
    Math.abs(f.x) + Math.abs(f.y) > 2e-3 ||
    Math.abs(f.vx) + Math.abs(f.vy) > 2e-2 ||
    Math.abs(tx) + Math.abs(ty) > 2e-3
  );
}

/** A bend as drawn: along (`nx`, `ny`), reaching `d` cm at the card's far edge, `l` cm from its middle. */
export interface Bend {
  nx: number;
  ny: number;
  /** Height of the far edge on the (`nx`, `ny`) side, cm; the other edge is at -d. 0 is flat. */
  d: number;
  l: number;
}

export const bend = (): Bend => ({ nx: 1, ny: 0, d: 0, l: HW });

/**
 * The bend a turning draws, at `gain` (0 to 1). The edges trail: where the
 * turn carries a point toward +z it sits back toward -z. The deflection
 * grows with the edge's speed and saturates at FLEX.max, so a hard flick
 * never folds the card.
 */
export function bendOf(f: Flex, gain: number, out: Bend): Bend {
  const m = Math.hypot(f.x, f.y);
  if (m < 1e-4 || gain <= 0) {
    out.nx = 1;
    out.ny = 0;
    out.d = 0;
    out.l = HW;
    return out;
  }
  out.nx = f.x / m;
  out.ny = f.y / m;
  out.l = Math.abs(out.nx) * HW + Math.abs(out.ny) * HH;
  const d = -gain * FLEX.max * Math.tanh((FLEX.lag * m * out.l) / FLEX.max);
  // Under a twentieth of a millimetre nothing shows: flat, exactly.
  out.d = Math.abs(d) < 5e-4 ? 0 : d;
  return out;
}

/** Height (cm) of the bent card over its own plane at (x, y), card cm from its middle. */
export function bendHeight(b: Bend, x: number, y: number): number {
  if (b.d === 0) return 0;
  const s = (x * b.nx + y * b.ny) / b.l;
  return b.d * s * Math.abs(s);
}

/** The slope of that height along the bend's direction (cm per cm): the gradient is this times (nx, ny). */
export function bendSlope(b: Bend, x: number, y: number): number {
  if (b.d === 0) return 0;
  return (2 * b.d * Math.abs(x * b.nx + y * b.ny)) / (b.l * b.l);
}

/**
 * The same bend seen from the reverse, in the reverse's own frame (x runs
 * the other way and so does z): what the kite and the calendar's mark ride.
 */
export function reverseHeight(b: Bend, x: number, y: number): number {
  return b.d === 0 ? 0 : -bendHeight(b, -x, y);
}

/** The reverse's slope at a point of its own frame: rise per cm along its x and along its y. */
export function reverseSlope(
  b: Bend,
  x: number,
  y: number,
  out: { x: number; y: number },
): { x: number; y: number } {
  const k = bendSlope(b, -x, y);
  out.x = k * b.nx;
  out.y = -k * b.ny;
  return out;
}

/**
 * How much a card at this height off the wall flexes (0 to 1): nothing in
 * the hand or set aside, all of it held up to the camera, nothing again as
 * it flies into the page.
 */
export function flexGain(z: number): number {
  const up = (z - FLEX.from) / (FLEX.full - FLEX.from);
  const out = (z - FLEX.until) / (FLEX.gone - FLEX.until);
  const s = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  return s(up) * (1 - s(out));
}

/** A unit quaternion: x, y, z, w. */
export type Quat = [number, number, number, number];

/**
 * The turn from one orientation to the next as the turned thing itself sees
 * it: radians about its own x and y axes, written into `out`. Returns the
 * whole angle turned (about all three).
 */
export function turnBetween(
  prev: Readonly<Quat>,
  now: Readonly<Quat>,
  out: { x: number; y: number },
): number {
  // delta = conj(prev) * now.
  const [ax, ay, az, aw] = [-prev[0], -prev[1], -prev[2], prev[3]];
  const [bx, by, bz, bw] = now;
  let x = aw * bx + ax * bw + ay * bz - az * by;
  let y = aw * by - ax * bz + ay * bw + az * bx;
  let w = aw * bw - ax * bx - ay * by - az * bz;
  if (w < 0) {
    x = -x;
    y = -y;
    w = -w;
  }
  const half = Math.hypot(x, y, aw * bz + ax * by - ay * bx + az * bw);
  if (half < 1e-9) {
    out.x = 0;
    out.y = 0;
    return 0;
  }
  const angle = 2 * Math.atan2(half, w);
  out.x = (x * angle) / half;
  out.y = (y * angle) / half;
  return angle;
}

/**
 * The turning that bends a card, from its orientation last frame and this
 * one `dt` seconds apart, in the card's own frame. A cut between poses (more
 * than FLEX.cut in one frame) is no motion. Writes the rate of height change
 * per cm along x and y into `out`.
 */
export function turning(
  prev: Readonly<Quat>,
  now: Readonly<Quat>,
  dt: number,
  out: { x: number; y: number },
): { x: number; y: number } {
  const angle = turnBetween(prev, now, out);
  if (angle > FLEX.cut || dt <= 0 || angle === 0) {
    out.x = 0;
    out.y = 0;
    return out;
  }
  // Angular velocity about the card's own x and y axes.
  let wx = out.x / dt;
  let wy = out.y / dt;
  const m = Math.hypot(wx, wy);
  if (m > FLEX.cap) {
    wx *= FLEX.cap / m;
    wy *= FLEX.cap / m;
  }
  // A point (px, py) rises at wx * py - wy * px.
  out.x = -wy;
  out.y = wx;
  return out;
}
