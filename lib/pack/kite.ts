/**
 * The kite on the Interests reverse. Its flight, and nothing drawn: wind with
 * gusts that travel across the card, a line that goes slack and pulls tight, a
 * sail that slips along its spine and resists across it, a tail that drags.
 * Everything is in the reverse's design units (504 by 704, y down) and
 * seconds, at a fixed step, so it flies the same on every screen and is unit
 * tested.
 */

export const CARD_W = 504;
export const CARD_H = 704;
/** The hands holding the line, as printed. */
export const HAND = { x: 134, y: 470 };
/** Where the kite stands when nobody leads it. */
export const HOME = { x: 350, y: 296 };
/** The middle of the sail may be led anywhere in here. */
const SKY = { x0: 78, x1: 440, y0: 262, y1: 606 };
/** A press or a pointer below this line is the kite's; above it is the text. */
const SKY_TOP = 218;

/** The sail's height along the spine, its width, and where its middle sits from the nose. */
export const SAIL = { w: 64, h: 92, cross: 0.36 };
const NOSE = SAIL.h * 0.4;
const FOOT = SAIL.h - NOSE;
/** From the middle down the spine to where the line is tied. */
const BRIDLE = 5;

export const LINE_NODES = 18;
export const TAIL_NODES = 13;
const LINK = 10.5;

const STEP = 1 / 120;
const GRAVITY = 190;
/** What the wind and the sail's lift pull on the line with at home, units per second squared. */
const PULL = 640;
/** The sail's drag a second, across the spine and along it. */
const DRAG = { across: 4.6, along: 1.7 };
/** The line: how hard it pulls once tight. It is paid out faster than it is reeled in. */
const LINE = { stiff: 420, damp: 24, out: 640, in: 300, spare: 5 };
/** Leading: how firmly, how damped, and the most it may pull. */
const LEAD = { k: 44, c: 5.4, max: 6800 };
const LOOP = { seconds: 0.78, speed: 330 };
const LINE_HOME = Math.hypot(HOME.x - HAND.x, HOME.y - HAND.y);

interface Point {
  x: number;
  y: number;
}
interface Node extends Point {
  /** Where it was one step ago. */
  px: number;
  py: number;
}

export interface Kite extends Point {
  vx: number;
  vy: number;
  /** The nose's bearing: 0 up, clockwise, radians; and its rate. */
  a: number;
  w: number;
  /** Line paid out. */
  length: number;
  line: Node[];
  tail: Node[];
  /** How full the sail is, about 0.3 to 1.3, and its rate. */
  full: number;
  fullV: number;
  /** Speed across its own spine, positive to its right. */
  slip: number;
  /** A loop under way: seconds left, which way it turns, how fast it flies. */
  loop: { left: number; dir: 1 | -1; speed: number } | null;
  t: number;
  acc: number;
}

export interface KiteInput {
  /** Where it is led to; null lets it go home. */
  lead: Point | null;
  /** The card's own turning about the vertical, radians a second: the kite feels it as wind. */
  sway: number;
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const node = (x: number, y: number): Node => ({ x, y, px: x, py: y });

/** The wind at a point: a steady breeze, stronger aloft, with gusts that cross the card. */
export function windAt(x: number, y: number, t: number, out: Point): Point {
  const aloft = 0.72 + 0.4 * clamp((640 - y) / 400, 0, 1);
  const gust = Math.max(0, Math.sin(t * 0.43 - x * 0.0022 + 2.2)) ** 10 * 74;
  out.x =
    (92 +
      gust +
      25 * Math.sin(t * 0.71 - x * 0.005) +
      13 * Math.sin(t * 1.63 - x * 0.011 + 1.3) +
      5 * Math.sin(t * 3.7 - x * 0.021 + y * 0.013)) *
    aloft;
  out.y =
    (-6 -
      gust * 0.22 +
      15 * Math.sin(t * 0.89 + y * 0.008 + 0.7) +
      8 * Math.sin(t * 2.1 - x * 0.013)) *
    aloft;
  return out;
}

/** The sail's drag in an apparent wind, for a nose bearing `a`. */
function sailDrag(ax: number, ay: number, a: number, out: Point): Point {
  const nx = Math.sin(a);
  const ny = -Math.cos(a);
  const along = ax * nx + ay * ny;
  const across = ax * -ny + ay * nx;
  out.x = DRAG.along * along * nx + DRAG.across * across * -ny;
  out.y = DRAG.along * along * ny + DRAG.across * across * nx;
  return out;
}

const homeDir = { x: (HOME.x - HAND.x) / LINE_HOME, y: (HOME.y - HAND.y) / LINE_HOME };
const HOME_BEARING = 0.26;
/** The steady force that, with the mean wind's drag, pulls straight along the line at home. */
const TRIM = (() => {
  const d = sailDrag(92 * 1.066, -6 * 1.066, HOME_BEARING, { x: 0, y: 0 });
  return { x: homeDir.x * PULL - d.x, y: homeDir.y * PULL - d.y };
})();

const bridleX = (k: Kite): number => k.x - Math.sin(k.a) * BRIDLE;
const bridleY = (k: Kite): number => k.y + Math.cos(k.a) * BRIDLE;
const footX = (k: Kite): number => k.x - Math.sin(k.a) * FOOT;
const footY = (k: Kite): number => k.y + Math.cos(k.a) * FOOT;

function place(k: Kite, x: number, y: number, a: number): void {
  k.x = x;
  k.y = y;
  k.a = a;
  k.vx = k.vy = k.w = 0;
  const bx = bridleX(k);
  const by = bridleY(k);
  k.line.forEach((n, i) => {
    const f = i / (LINE_NODES - 1);
    n.x = n.px = HAND.x + (bx - HAND.x) * f;
    n.y = n.py = HAND.y + (by - HAND.y) * f + Math.sin(f * Math.PI) * 10;
  });
  k.tail.forEach((n, i) => {
    n.x = n.px = footX(k) - i * LINK * 0.35;
    n.y = n.py = footY(k) + i * LINK * 0.93;
  });
}

/** A kite already standing at home, its line and tail settled: what a still page shows. */
export function createKite(): Kite {
  const k: Kite = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    a: 0,
    w: 0,
    length: LINE_HOME,
    line: Array.from({ length: LINE_NODES }, () => node(0, 0)),
    tail: Array.from({ length: TAIL_NODES }, () => node(0, 0)),
    full: 0.7,
    fullV: 0,
    slip: 0,
    loop: null,
    t: 0,
    acc: 0,
  };
  place(k, HOME.x, HOME.y, HOME_BEARING);
  const still: KiteInput = { lead: null, sway: 0 };
  for (let i = 0; i < 360; i++) step(k, still);
  return k;
}

/** Thrown up from the hands: the card has just been turned to it. */
export function launchKite(k: Kite): void {
  place(k, HAND.x + 46, HAND.y - 58, 0.2);
  k.length = 74;
  k.vx = 190;
  k.vy = -210;
  k.loop = null;
  k.full = 0.3;
  k.acc = 0;
}

/** Flies one loop, on from wherever it is heading. False if it is in one. */
export function loopKite(k: Kite): boolean {
  if (k.loop) return false;
  const speed = Math.hypot(k.vx, k.vy);
  // Round toward the card's middle, so the loop has room.
  const heading = speed > 60 ? Math.atan2(k.vy, k.vx) : k.a - Math.PI / 2;
  const right = -Math.sin(heading) * (CARD_W / 2 - k.x) + Math.cos(heading) * (430 - k.y);
  const go = Math.max(LOOP.speed, Math.min(speed, 480));
  k.vx = Math.cos(heading) * go;
  k.vy = Math.sin(heading) * go;
  k.loop = { left: LOOP.seconds, dir: right >= 0 ? 1 : -1, speed: go };
  return true;
}

/** The point of the sky under a reverse uv (u right, v up); null above it, where the text is. */
export function skyAt(u: number, v: number): Point | null {
  const y = (1 - v) * CARD_H;
  if (y < SKY_TOP) return null;
  return { x: u * CARD_W, y };
}

/** Whether a point is on the sail, with a finger's slack. */
export const onSail = (k: Kite, p: Point): boolean => Math.hypot(p.x - k.x, p.y - k.y) < 62;

const wind: Point = { x: 0, y: 0 };
const drag: Point = { x: 0, y: 0 };

function step(k: Kite, input: KiteInput): void {
  const dt = STEP;
  k.t += dt;
  const { lead } = input;
  const goalX = lead ? clamp(lead.x, SKY.x0, SKY.x1) : HOME.x;
  const goalY = lead ? clamp(lead.y, SKY.y0, SKY.y1) : HOME.y;

  // The line: paid out as the kite is led away, reeled in as it comes back.
  const wantLine = lead ? Math.max(58, Math.hypot(goalX - HAND.x, goalY - HAND.y)) : LINE_HOME;
  k.length += clamp((wantLine - k.length) * 7, -LINE.in, LINE.out) * dt;

  windAt(k.x, k.y, k.t, wind);
  wind.x -= input.sway * 85;
  const ax = wind.x - k.vx;
  const ay = wind.y - k.vy;
  sailDrag(ax, ay, k.a, drag);
  let fx = drag.x + TRIM.x;
  let fy = drag.y + TRIM.y;

  const toX = k.x - HAND.x;
  const toY = k.y - HAND.y;
  const reach = Math.hypot(toX, toY) || 1;
  const ux = toX / reach;
  const uy = toY / reach;

  if (k.loop) {
    // Lift turned into a circle: the speed is kept, its direction goes once round.
    const L = k.loop;
    L.left -= dt;
    const turn = ((Math.PI * 2) / LOOP.seconds) * dt * L.dir;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const vx = k.vx * c - k.vy * s;
    const vy = k.vx * s + k.vy * c;
    const now = Math.hypot(vx, vy) || 1;
    // A little faster down than up, as a loop is.
    const want = L.speed * (1 + 0.14 * (vy / now));
    const hold = 1 + (want / now - 1) * 0.25;
    k.vx = vx * hold;
    k.vy = vy * hold;
    fx = fy = 0;
    // The hands give it the line the loop takes, so it never comes out of it on a jerk.
    k.length = Math.max(k.length, reach);
    if (L.left <= 0) k.loop = null;
  } else {
    if (lead) {
      // Steering: toward the point, and against what the breeze does sideways of the line.
      const side = fx * -uy + fy * ux;
      fx -= -uy * side * 0.85;
      fy -= ux * side * 0.85;
      let lx = (goalX - k.x) * LEAD.k;
      let ly = (goalY - k.y) * LEAD.k;
      const l = Math.hypot(lx, ly);
      if (l > LEAD.max) {
        lx *= LEAD.max / l;
        ly *= LEAD.max / l;
      }
      fx += lx - k.vx * LEAD.c;
      fy += ly - k.vy * LEAD.c;
    } else {
      // Nobody leads: the hands still work the line a little, back toward home.
      fx += (goalX - k.x) * 2.4;
      fy += (goalY - k.y) * 2.4;
    }
    // Tight, it pulls toward the hands; slack, it does nothing at all.
    const over = reach - k.length;
    if (over > 0) {
      const out = k.vx * ux + k.vy * uy;
      const t = LINE.stiff * over + LINE.damp * Math.max(0, out);
      fx -= ux * t;
      fy -= uy * t;
    }
  }
  // The card's edges turn it back.
  if (k.x < SKY.x0 - 14) fx += (SKY.x0 - 14 - k.x) * 220;
  if (k.x > SKY.x1 + 14) fx -= (k.x - SKY.x1 - 14) * 220;
  if (k.y < SKY.y0 - 10) fy += (SKY.y0 - 10 - k.y) * 220;
  if (k.y > SKY.y1 + 14) fy -= (k.y - SKY.y1 - 14) * 220;

  k.vx += fx * dt;
  k.vy += fy * dt;
  k.x += k.vx * dt;
  k.y += k.vy * dt;

  // The nose: away from the hands and up at rest, into the way it flies as it speeds up.
  const speed = Math.hypot(k.vx, k.vy);
  const into = Math.min(3.4, (speed / 230) ** 2);
  const inv = speed > 1 ? into / speed : 0;
  const hx = ux * 0.55 + k.vx * inv;
  const hy = uy * 0.55 - 0.8 + k.vy * inv;
  const want = Math.atan2(hx, -hy);
  let off = want - k.a;
  off -= Math.PI * 2 * Math.round(off / (Math.PI * 2));
  const firm = k.loop ? 420 : 62 + speed * 0.16;
  // The tail holds its foot: it turns the sail toward where it streams.
  const t2 = k.tail[2];
  const tx = t2.x - footX(k);
  const ty = t2.y - footY(k);
  const sn = Math.sin(k.a);
  const cs = Math.cos(k.a);
  const pull = (tx * cs + ty * sn) / (LINK * 2);
  k.w += (off * firm - k.w * (k.loop ? 24 : 8.2) - pull * 7 + ax * 0.012 * cs) * dt;
  k.a += k.w * dt;

  // The sail fills with what blows on it, and flutters as it does.
  const fill = clamp(0.5 + (Math.hypot(ax, ay) - 60) / 380, 0.3, 1.25);
  k.fullV += ((fill - k.full) * 190 - k.fullV * 9) * dt;
  k.full += k.fullV * dt;
  const slip = k.vx * cs + k.vy * sn;
  k.slip += (slip - k.slip) * Math.min(1, 9 * dt);

  // The line hangs between the hands and the bridle.
  const line = k.line;
  const last = LINE_NODES - 1;
  const lx = bridleX(k);
  const ly = bridleY(k);
  const span = Math.hypot(lx - HAND.x, ly - HAND.y) || 1;
  const cx = (lx - HAND.x) / span;
  const cy = (ly - HAND.y) / span;
  calm(line, 14);
  for (let i = 1; i < last; i++) {
    const n = line[i];
    windAt(n.x, n.y, k.t, wind);
    const vx = n.x - n.px;
    const vy = n.y - n.py;
    n.px = n.x;
    n.py = n.y;
    // Its weight and the wind bow it across; along it they would only bunch it at one end.
    const across = wind.x * 1.5 * -cy + GRAVITY * cx;
    n.x += vx + (across * -cy - (vx / dt) * 4.2) * dt * dt;
    n.y += vy + (across * cx - (vy / dt) * 4.2) * dt * dt;
  }
  line[0].x = HAND.x;
  line[0].y = HAND.y;
  line[last].x = lx;
  line[last].y = ly;
  const seg = (Math.max(k.length, span) + LINE.spare) / last;
  // A thread has no kinks: each node leans a little toward the middle of its neighbours.
  for (let i = 1; i < last; i++) {
    const n = line[i];
    n.x += ((line[i - 1].x + line[i + 1].x) / 2 - n.x) * 0.03;
    n.y += ((line[i - 1].y + line[i + 1].y) / 2 - n.y) * 0.03;
  }
  for (let r = 0; r < 14; r++) {
    for (let j = 0; j < last; j++) {
      // Both ways along it, so neither end is favoured.
      const i = r & 1 ? last - 1 - j : j;
      tie(line, i, i + 1, seg, "most", last);
    }
  }

  // The tail: light, in the same wind, heavier where it holds a bow.
  const tail = k.tail;
  calm(tail, 11);
  for (let i = 1; i < TAIL_NODES; i++) {
    const n = tail[i];
    windAt(n.x, n.y, k.t, wind);
    const c = isBow(i) ? 4.4 : 3;
    // Eddies off the sail run down it: it ripples even in a steady breeze.
    const eddy = Math.sin(k.t * 7.3 - i * 0.82) * (10 + 5.5 * i) * k.full;
    const vx = n.x - n.px;
    const vy = n.y - n.py;
    n.px = n.x;
    n.py = n.y;
    n.x += vx + (eddy * 0.8 + (wind.x * 0.4 - input.sway * 60 - vx / dt) * c) * dt * dt;
    n.y += vy + (eddy * 0.6 + GRAVITY + (wind.y * 0.4 - vy / dt) * c) * dt * dt;
  }
  tail[0].x = tail[0].px = footX(k);
  tail[0].y = tail[0].py = footY(k);
  for (let r = 0; r < 12; r++)
    for (let i = 1; i < TAIL_NODES; i++) {
      // It stays over the card.
      tail[i].x = clamp(tail[i].x, 12, CARD_W - 12);
      tail[i].y = Math.min(tail[i].y, CARD_H - 14);
      tie(tail, i - 1, i, LINK, "exactly", -1);
      // It bends like a ribbon: it never folds.
      if (i > 1) tie(tail, i - 2, i, LINK * 1.9, "least", -1);
      if (i > 3) tie(tail, i - 4, i, LINK * 3.1, "least", -1);
    }
}

/** Evens out neighbours' speeds: thread and ribbon lose a wobble along themselves. */
function calm(nodes: Node[], rate: number): void {
  const f = rate * STEP;
  for (let i = 1; i < nodes.length - 1; i++) {
    const a = nodes[i - 1];
    const n = nodes[i];
    const b = nodes[i + 1];
    const vx = n.x - n.px;
    const vy = n.y - n.py;
    n.px = n.x - (vx + ((a.x - a.px + b.x - b.px) / 2 - vx) * f);
    n.py = n.y - (vy + ((a.y - a.py + b.y - b.py) / 2 - vy) * f);
  }
}

/**
 * Holds two nodes a length apart: exactly, at least (it bends, it does not
 * fold) or at most (a thread pulls and never pushes). The first node never
 * moves, nor does `end`; their partner takes the whole correction.
 */
function tie(
  nodes: Node[],
  i: number,
  j: number,
  length: number,
  how: "exactly" | "least" | "most",
  end: number,
): void {
  const a = nodes[i];
  const b = nodes[j];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  if ((how === "least" && d >= length) || (how === "most" && d <= length)) return;
  const e = (d - length) / d;
  const fa = i === 0 ? 0 : j === end ? 1 : 0.5;
  const fb = j === end ? 0 : i === 0 ? 1 : 0.5;
  a.x += dx * e * fa;
  a.y += dy * e * fa;
  b.x -= dx * e * fb;
  b.y -= dy * e * fb;
}

/** The tail's nodes that carry a bow. */
export const BOWS = [3, 6, 9, 12] as const;
const isBow = (i: number): boolean => i % 3 === 0;

/** Advances by real time, in fixed steps; a long gap (a hidden tab) is not made up. */
export function stepKite(k: Kite, input: KiteInput, seconds: number): void {
  k.acc += clamp(seconds, 0, 0.05);
  while (k.acc >= STEP) {
    step(k, input);
    k.acc -= STEP;
  }
}
