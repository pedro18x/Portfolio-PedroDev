/**
 * Layout math shared by the scene (world poses) and the HTML layer
 * (projected bounds). Pixel values are CSS px in the stage; conversions go
 * through the visible world height at the z = 0 plane, so the scene composes
 * like a 2D layout while staying real 3D.
 */
import { SET_SIZE } from "../cards";
import { CAMERA, CARD, MOBILE_MAX_WIDTH, PACK, SHORT_SCREEN_MAX_HEIGHT } from "./tunables";

export interface Pose {
  x: number;
  y: number;
  z: number;
  rx: number; // radians
  ry: number;
  rz: number;
  s: number; // uniform scale
}

export const pose = (p: Partial<Pose> = {}): Pose => ({
  x: 0,
  y: 0,
  z: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  s: 1,
  ...p,
});

export interface Viewport {
  width: number; // CSS px
  height: number;
}

/** Visible world height (cm) at z = 0 for the fixed product camera. */
export const worldHeight = (): number =>
  2 * CAMERA.distance * Math.tan((CAMERA.fov * Math.PI) / 360);

/** World units per CSS pixel at z = 0. */
export const worldPerPx = (vp: Viewport): number => worldHeight() / vp.height;

export const isMobile = (vp: Viewport): boolean => vp.width < MOBILE_MAX_WIDTH;

/**
 * A phone's GPU and memory budget, decided by the screen's short side rather
 * than the window's current width: a phone held sideways is still a phone
 * (heat, a lost context), and a narrow desktop window is still a desktop.
 * Composition keeps following the width (isMobile).
 */
export const lowPowerDevice = (): boolean =>
  typeof window !== "undefined" &&
  Math.min(window.screen.width, window.screen.height) < MOBILE_MAX_WIDTH;

/**
 * The density the card and pouch canvases are drawn at: the screen's own
 * pixel ratio, capped at 2 (1.5 on a phone). The first images follow it, so
 * a 1x desktop does not download prints its canvas throws away.
 */
export const textureDpr = (): number =>
  Math.min(lowPowerDevice() ? 1.5 : 2, Math.max(1, window.devicePixelRatio || 1));

const deg = (d: number): number => (d * Math.PI) / 180;

/**
 * A phone's stage in CSS px: what the HTML layer keeps for itself, so the
 * cards take all the room between. `top` is the status line; `handHud` and
 * `inspectHud` are the bottom stack in each phase (the links, the hint and
 * the pills; the hint and the pills), measured from the page. The hand
 * keeps a wider gap: the fan's feet hang a little under the focused card.
 */
const PHONE = { top: 70, handHud: 153, inspectHud: 116, gap: 14, handGap: 22 };
// On a narrow landscape screen the hand drops its hint, keeping both
// rows of controls and the focused card clear of one another.
const handSpace = (vp: Viewport) =>
  vp.height <= SHORT_SCREEN_MAX_HEIGHT
    ? { top: 54, bottom: 130 }
    : { top: PHONE.top, bottom: PHONE.handHud + PHONE.handGap };

/**
 * The phone's hand is a fan held from below: every card turns about one
 * point under the hand, so the tops spread and the feet stay together, and
 * a neighbour shows as a wedge of its top corner, not a strip of cut words.
 */
const FAN = {
  /** The pivot under the focused card's centre, in card heights. */
  pivot: 0.5,
  /** Degrees a card leans at 1, 2 and 3 places from the focus (further ones stay with the third). */
  lean: [0, 13, 23, 28],
  /** A neighbour's size against the focused card. */
  behind: 0.93,
  /** World units each place sits further back. */
  depth: 0.9,
};

/**
 * Screen-space design sizes (CSS px). Scaled by stage height so short
 * viewports keep the composition instead of clipping.
 */
function metrics(vp: Viewport) {
  const mobile = isMobile(vp);
  const wpp = worldPerPx(vp);
  const ratio = CARD.height / CARD.width;
  // Everything scales with the viewport height so a large screen gets a large
  // pack and hand, not a small one floating in the middle. Width still caps
  // narrow screens.
  // A phone's focused card takes the room between the status line and the
  // controls, up to 82% of the width (the fan needs the rest); a short
  // screen (an in-app browser on a small phone) gets a smaller card.
  const { top, bottom } = handSpace(vp);
  const handCardPx = mobile
    ? Math.max(96, Math.min(vp.width * 0.82 * ratio, vp.height - top - bottom))
    : Math.min(vp.height * 0.45, (vp.width / 5.2) * ratio);
  const inspectCardPx = Math.min(vp.width * 0.42 * ratio, vp.height * 0.7);
  const packPx = Math.min(vp.height * 0.62, mobile ? vp.width * 1.05 : vp.width * 0.5);
  return { mobile, wpp, handCardPx, inspectCardPx, packPx };
}

/** Sealed pack: slightly above centre, turned a little like a product shot. */
export function packPose(vp: Viewport): Pose {
  const m = metrics(vp);
  const s = (m.packPx * m.wpp) / PACK.height;
  return pose({ y: 0.4, rx: deg(-6), ry: deg(-14), rz: deg(-4), s });
}

/**
 * Cards while still inside the pack: a stack under the film, 72% of the
 * pouch's height (the design's 63 × 88 card in a 70 × 100 pouch, with room
 * for the crimp and the pinch), centred a little below the pouch's centre.
 * The hand cards are 45% of the viewport against a pack of 62%, so the
 * stack keeps its size when it leaves the wrapper.
 */
export function stackPose(i: number, packP: Pose): Pose {
  const s = (packP.s * PACK.height * 0.72) / CARD.height;
  return pose({
    x: packP.x + i * 0.022 * packP.s,
    y: packP.y - 0.45 * packP.s,
    // Nudged toward the front and packed close: the back sheet is flatter
    // (PACK.backInflation), and a looser stack pokes through it at the edges.
    // In the pouch's own centimetres, so the stack stays under the film at
    // every pack size (in world units it broke through on phones).
    z: packP.z + packP.s * (0.034 + (i - 2) * CARD.thickness * 0.87),
    rx: packP.rx,
    ry: packP.ry,
    rz: packP.rz,
    s,
  });
}

type Vec = [number, number, number];
/** `v` turned by `rx`, then `ry`: three.js's XYZ Euler order, without the roll. */
const turn = ([x, y, z]: Vec, rx: number, ry: number): Vec => {
  const x1 = x * Math.cos(ry) + z * Math.sin(ry);
  const z1 = -x * Math.sin(ry) + z * Math.cos(ry);
  return [x1, y * Math.cos(rx) - z1 * Math.sin(rx), y * Math.sin(rx) + z1 * Math.cos(rx)];
};
/** The inverse of `turn`. */
const unturn = ([x, y, z]: Vec, rx: number, ry: number): Vec => {
  const y1 = y * Math.cos(rx) + z * Math.sin(rx);
  const z1 = -y * Math.sin(rx) + z * Math.cos(rx);
  return [x * Math.cos(ry) - z1 * Math.sin(ry), y1, x * Math.sin(ry) + z1 * Math.cos(ry)];
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const easeSpan = (x: number, start: number, end: number) => {
  const t = Math.max(0, Math.min(1, (x - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

/** A tall stage has room for two rows of stock around the original print.
 * Switch on the shape of the stage, independently of the hand controls. */
export const portraitCoast = (vp: Viewport) => vp.width <= vp.height * 1.02;

/**
 * The pack, the uncut landscape and the hand share the same five cards.
 * First slide a tight stack up the tilted pouch's axis.
 * The corners don't leave the stack until its foot is through the mouth.
 * Collect the four corners behind 03 as they roll over, then let the centre
 * turn on top of the printed faces. There is always paper under the turn.
 */
export function coastPose(vp: Viewport, pack: Pose, i: number, u: number, to: Pose): Pose {
  const portrait = portraitCoast(vp);
  const d = i - 2;
  const leaf = Math.abs(d);
  const side = Math.sign(d);
  const wpp = worldPerPx(vp);
  const order = [0, 2, 4, 3, 1][i];
  const inside = stackPose(order, pack);
  const up = packUp(pack);
  // Load the lift for two frames. The stock is still going up when it
  // starts to unfold, carrying the last of the pull into the outer leaves.
  const t = Math.min(1, u / 0.32);
  const lift = 1 - (1 - t) ** 3 * (1 + 3 * t);
  const rise = lift * pack.s * 2.88;
  const free = easeSpan(u, 0.225, 0.474);
  const lag = (4 - order) * 0.008;
  const open = easeSpan(u, 0.225 + lag, 0.473 + lag);
  const swing = Math.sin(open * Math.PI);
  const breathe = easeSpan(u, 0.41, 0.665);
  // The corners peel through the centre in sequence. Start carrying
  // them out to the hand before they finish folding in. The first two
  // faces have landed by the time the figure turns edge-on.
  const gather = easeSpan(u, 0.58 + i * 0.006, 0.793 + i * 0.006);
  const turnAt = 0.642 + i * 0.018;
  const roll = d === 0 ? easeSpan(u, 0.74, 0.93) : easeSpan(u, turnAt, turnAt + 0.149);
  const start = d === 0 ? 0.724 : turnAt + 0.046;
  const slide = Math.max(0, Math.min(1, (u - start) / (0.96 + 0.01 * i - start)));
  const deal = 1 - (1 - slide) ** 3 * (1 + 3 * slide);
  const arc = Math.sin(roll * Math.PI);

  const target = portrait
    ? Math.min(vp.width * 0.447, vp.height * 0.278)
    : Math.min(vp.width * 0.18, vp.height * 0.335);
  const width = target * wpp * (0.96 + 0.079 * breathe);
  const gutter = width + 1.6 * wpp;
  // Two cards at left, 03 over the join, two at right. The window
  // carries the figure. Its backing print is uninterrupted sky and sea.
  const column = portrait ? side * 0.5 : d;
  const row = portrait ? [0.5, -0.5, 0, 0.5, -0.5][i] : 0;
  const fly = open + 0.07 * swing * open;
  const x = column * gutter * fly;
  const y = row * ((width * CARD.height) / CARD.width + 1.6 * wpp) * fly;
  const depth = portrait && !d ? 0.41 : 0;
  const scale = width / CARD.width;
  const tuck = Math.min(to.s, scale * (portrait ? 1.18 : 1.045));
  const palm = tuck * CARD.width;
  // On the ribbon the outside leaf pivots toward its neighbour. Keep
  // the thin edge against paper as the face disappears.
  const fold = portrait ? 0.245 : 0.395;
  const hinge = !portrait && leaf === 2 ? -side * 0.195 * palm * arc : 0;
  const packWeight = 1 - free;
  // Keep the leaves in parallel planes as the deck tilts. In world
  // coordinates, a raised corner would cut through the centre print.
  const pitch = pack.rx * packWeight - 0.128 * Math.sin(free * Math.PI);
  const yaw = pack.ry * packWeight;
  const back = (4 - order) * 0.24 * Math.sin(free * Math.PI);
  const [fanX, fanY, fanZ] = turn([x, y, depth * free - back], pitch, yaw);
  const turnDepth = (d === 0 ? 0.48 : -0.53) * arc * palm;
  const flare = Math.sin(deal * Math.PI);
  return pose({
    x:
      mix(mix((inside.x + up.x * rise) * packWeight + fanX, d * fold * palm, gather), to.x, deal) +
      hinge +
      (d === 0 ? -0.094 * palm * arc : d * 0.036 * palm * flare),
    y:
      mix(
        mix(
          mix(inside.y + up.y * rise, 0.035 + 0.14 * breathe, free) + fanY,
          0.56 - leaf * 0.06 * palm,
          gather,
        ),
        to.y,
        deal,
      ) +
      0.23 * arc +
      0.15 * flare,
    z:
      mix(
        mix((inside.z + up.z * rise) * packWeight + fanZ, 0.52 - (4 - order) * 0.19, gather),
        to.z,
        deal,
      ) + turnDepth,
    rx: pitch - 0.065 * arc,
    ry: Math.PI * (1 - roll) + yaw,
    rz:
      mix(
        -pack.rz * packWeight +
          (d * 0.075 - 0.12) * swing +
          d * 0.147 * gather * Math.cos(roll * Math.PI),
        to.rz,
        deal,
      ) +
      0.09 * arc,
    s: mix(mix(mix(inside.s, scale, free), tuck, gather), to.s, deal) * (1 + 0.034 * flare),
  });
}

/** World direction of a pack's own +y: the way out of its mouth. */
export function packUp(packP: Pose): { x: number; y: number; z: number } {
  const [x, y, z] = turn([-Math.sin(packP.rz), Math.cos(packP.rz), 0], packP.rx, packP.ry);
  return { x, y, z };
}

/**
 * How far in front each pose lies in its own facing, as a place in a stack:
 * 0 for the one furthest back. Ties keep the set's order.
 */
export function depthOrder(poses: Pose[], packP: Pose): number[] {
  const depth = poses.map(
    (p) => unturn([p.x - packP.x, p.y - packP.y, p.z - packP.z], p.rx, p.ry)[2],
  );
  const slot: number[] = [];
  poses
    .map((_, i) => i)
    .sort((a, b) => depth[a] - depth[b] || a - b)
    .forEach((i, k) => {
      slot[i] = k;
    });
  return slot;
}

/**
 * A card on its way from the hand into the pack (a put-away). The hand
 * squares to the pouch's tilt as one body, turning about the pack's centre:
 * cards turned about their own centres side by side change which is in
 * front where they overlap, at once. The cards slide home in that turning
 * frame. `back` (world units) moves the whole hand straight away from the
 * camera, so it can wait behind the pouch's face without leaving the
 * pouch's outline on screen. `u` is the slide's progress, `r` the turn's.
 * `depth` is the progress of the step toward or away from the camera in
 * that frame, when it is not the slide's own: cards that slide at their own
 * pace keep one depth progress between them, so their order never changes.
 */
export function gatherPose(
  from: Pose,
  to: Pose,
  packP: Pose,
  u: number,
  r: number,
  back: number,
  depth = u,
): Pose {
  const a = unturn([from.x - packP.x, from.y - packP.y, from.z - packP.z], from.rx, from.ry);
  const b = unturn([to.x - packP.x, to.y - packP.y, to.z - packP.z], to.rx, to.ry);
  const rx = mix(from.rx, to.rx, r);
  const ry = mix(from.ry, to.ry, r);
  const [x, y, z] = turn([mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], depth)], rx, ry);
  return pose({
    x: packP.x + x,
    y: packP.y + y,
    z: packP.z + z - back,
    rx,
    ry,
    rz: mix(from.rz, to.rz, r),
    s: mix(from.s, to.s, u),
  });
}

/** Degrees a phone's card leans `a` places from the focus (a fraction while a finger drags). */
const fanLean = (a: number): number => {
  const last = FAN.lean.length - 1;
  const k = Math.min(Math.floor(a), last - 1);
  return mix(FAN.lean[k], FAN.lean[k + 1], Math.min(1, a - k));
};

/**
 * CSS px a finger travels to bring the next card to the middle of a phone's
 * hand: what the focused card's top edge travels over that step. The fan
 * turns about its feet, so the top is the part that moves with the finger;
 * measured at the middle, an ordinary swipe would run through three cards.
 */
export function handStepPx(vp: Viewport): number {
  const m = metrics(vp);
  return (FAN.pivot + 0.5) * m.handCardPx * Math.sin(deg(FAN.lean[1]));
}

/**
 * Cards in the hand. `focus` only matters on mobile, where it may be a
 * fraction: the fan is one continuous shape, so it follows a finger whole
 * (place, lean, size and depth together) and not as a row that slides.
 */
export function handPose(vp: Viewport, i: number, focus: number): Pose {
  const m = metrics(vp);
  const s = (m.handCardPx * m.wpp) / CARD.height;
  const d = i - (m.mobile ? focus : 2);
  if (m.mobile) {
    const a = Math.abs(d);
    const lean = deg(fanLean(a)) * Math.sign(d);
    const r = FAN.pivot * m.handCardPx * m.wpp;
    // The middle of the room between the status line and the controls.
    const { top, bottom } = handSpace(vp);
    const extra = Math.max(0, vp.height - top - bottom - m.handCardPx);
    const centrePx = (top + vp.height - bottom) / 2 + Math.min(24, extra * 0.14);
    return pose({
      x: r * Math.sin(lean),
      y: (vp.height / 2 - centrePx) * m.wpp - r * (1 - Math.cos(lean)),
      // The card's place in the set breaks the tie where two are level
      // (half way through a step), so they never share a plane.
      z: -a * FAN.depth - i * 0.004,
      rz: -lean,
      s: s * mix(1, FAN.behind, Math.min(1, a)),
    });
  }
  // Spec: at .55 scale, x = (i − 2) · 215, y = |i − 2| · 16, rotZ = (i − 2) · 7°,
  // expressed here as fractions of the card's on-screen width.
  const cardWidthPx = m.handCardPx / (CARD.height / CARD.width);
  const gapPx = Math.min(cardWidthPx * 0.776, (vp.width - cardWidthPx - 40) / 4);
  return pose({
    x: d * gapPx * m.wpp,
    // Slightly above the middle between the status line and the hint.
    y: -Math.abs(d) * 0.058 * cardWidthPx * m.wpp + 1.0,
    z: i * 0.03,
    rz: deg(d * -7),
    s,
  });
}

/**
 * Deal straight to the wide hand. The front card leads the travel slightly,
 * but the stack turns and changes depth together so no two faces cross.
 * Bias the clock in the middle only: all five start and land together.
 */
export function wideDealPose(from: Pose, to: Pose, pack: Pose, i: number, t: number): Pose {
  const travel = t + (i - 2) * 0.14 * t * (1 - t);
  const slide = 1 - (1 - travel * travel) ** 3;
  const turn = 1 - (1 - t * t) ** 5;
  return gatherPose(from, to, pack, slide, turn, 0, turn);
}

/**
 * On a phone, gather into a small fan before focusing in.
 * Keep the whole silhouette in frame on a phone. Depth follows the final
 * hand's stacking order so the faces never trade places as they spread.
 */
export function openingFanPose(vp: Viewport, i: number, slot: number): Pose {
  const d = i - 2;
  const width = Math.min(worldHeight() * 0.345, vp.width * worldPerPx(vp) * 0.39);
  return pose({
    x: d * width * 0.23,
    y: 1.3 - d * d * width * 0.047,
    z: 0.8 + (slot - 2) * 0.09,
    rz: deg(-d * 10),
    s: width / CARD.width,
  });
}

/**
 * A hovered card's lift (world units) along its own up axis: in the fan it
 * slides out along its length, the way a card is drawn from a hand, not
 * straight up across its own edges.
 */
export function liftAlong(rz: number, v: number): { x: number; y: number } {
  return { x: -Math.sin(rz) * v, y: Math.cos(rz) * v };
}

/** The lifted, centred card in inspection. */
export function inspectPose(vp: Viewport): Pose {
  const m = metrics(vp);
  const z = 2.5;
  const depth = (CAMERA.distance - z) / CAMERA.distance;
  // On short screens the printed reverse must finish above the controls.
  // Keep the approved composition wherever it fits; constrain only the
  // inspected card, leaving the pack, entrance and hand layouts unchanged.
  // Clear of the status line, so the card never crowds it. On short screens
  // (SHORT_SCREEN_MAX_HEIGHT, a landscape phone) the hint and the calendar's
  // range sit beside the controls instead of above them (globals.css), so
  // the card needs clearance for only the status line and one row.
  // A phone gives the card everything between the status line and its two
  // rows of controls: it is the one thing on the screen.
  const short = vp.height <= SHORT_SCREEN_MAX_HEIGHT && vp.width >= 548;
  const top = short ? 58 : m.mobile ? PHONE.top : 92;
  const bottom = short ? 68 : m.mobile ? PHONE.inspectHud + PHONE.gap : 144;
  const available = Math.max(80, vp.height - top - bottom);
  // Set phone width at the actual camera depth. Keep the same stock on
  // both sides and leave room for the kite to fly off its right edge.
  const desired = m.mobile ? (0.86 * vp.width * CARD.height) / CARD.width : m.inspectCardPx / depth;
  const constrained = desired > available;
  const height = Math.min(desired, available) * depth;
  const s = (height * m.wpp) / CARD.height;
  const y = constrained || m.mobile ? ((bottom - top) / 2) * m.wpp * depth : 0.55;
  // Slightly above centre so the hint and the pills sit below the card.
  // Below this height, a readable copy sits beside the physical card.
  const x = short ? -vp.width * 0.25 * m.wpp * depth : 0;
  return pose({ x, y, z, s });
}

/**
 * The card flown toward the camera until its paper fills the viewport: the
 * moment it stops being a card and becomes the page.
 */
export function zoomPose(vp: Viewport): Pose {
  const base = inspectPose(vp);
  return pose({ x: 0, y: 0.35 * base.s, z: CAMERA.distance - 9.5, s: base.s });
}

/** Half the inspection controls' row width (four pills), in CSS px. */
const CONTROLS_HALF_PX = 180;

/**
 * Where the non-selected cards rest while one is inspected: small (.28 of
 * print scale against .9 for the lifted card), two either side of the
 * controls along the bottom edge with their top quarter peeking in, at 55%
 * opacity. Phone neighbours travel out to either side of the selected card.
 */
export function recededPose(vp: Viewport, i: number, selected: number): Pose {
  const m = metrics(vp);
  const z = -4;
  // Apparent sizes and positions are set at the z = 0 plane, then scaled to depth.
  const depth = (CAMERA.distance - z) / CAMERA.distance;
  const inspect = inspectPose(vp);
  const inspectDepth = (CAMERA.distance - inspect.z) / CAMERA.distance;
  if (m.mobile) {
    // Keep the cards in reading order and on the same horizontal rail.
    // A later pick can then enter from the thumb's direction without
    // crossing the controls, even when a flip interrupts a step.
    const sign = Math.sign(i - selected);
    const s = inspect.s * 0.82 * (depth / inspectDepth);
    return pose({
      x: sign * (vp.width * 0.5 * m.wpp * depth + CARD.width * s * 0.6),
      y: inspect.y * (depth / inspectDepth),
      z,
      s,
    });
  }
  const s = inspect.s * (0.28 / 0.9) * (depth / inspectDepth);
  const apparentW = (CARD.width * s) / depth;
  const apparentH = (CARD.height * s) / depth;
  const n = SET_SIZE - 1;
  const j = i < selected ? i : i - 1; // position among the others
  const d = j - (n - 1) / 2;
  const spacing = Math.min(apparentW * 1.2, ((vp.width - 32) * m.wpp) / n);
  // The controls own the bottom centre: the others rest in two pairs either
  // side of them. When the tray cannot fit, park them below the edge.
  const aside = vp.width >= 900 && vp.height > SHORT_SCREEN_MAX_HEIGHT;
  const clear = (CONTROLS_HALF_PX + 24) * m.wpp + apparentW / 2;
  const x = aside ? Math.sign(d) * (clear + (Math.abs(d) - 0.5) * spacing) : d * spacing;
  const peek = aside ? 0.26 : -0.04; // fraction of the card above the bottom edge
  return pose({
    x: x * depth,
    y: (-(vp.height / 2) * m.wpp - apparentH * (0.5 - peek)) * depth,
    z,
    rz: deg(d * -2.5),
    s,
  });
}
