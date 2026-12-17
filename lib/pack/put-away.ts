/**
 * The hand closes as a single deck, face up. The wrapper catches the
 * falling stack and its seal follows. The move is a function of time so
 * a visitor can reopen the pack at any point, including mid-zip.
 */
import {
  depthOrder,
  gatherPose,
  packPose,
  packUp,
  stackPose,
  type Pose,
  type Viewport,
} from "./layout";
import { handRest, tearY, type Rig, type Vec3 } from "./rig";
import { PACK, PUT_AWAY, TEAR } from "./tunables";

const W = PACK.width;
/** The seam counts as torn from this far along it (the corner the hand pinches is not seam). */
const PINCH = 0.15;
/** The seam's sound: one tick per twelfth of its length (the tear's own). */
const TWELFTHS = 12;

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0..1 through a beat that starts `at` and takes `dur`. */
const span = (t: number, at: number, dur: number): number => clamp01((t - at) / dur);
const out3 = (x: number): number => 1 - (1 - x) ** 3;
const sineOut = (x: number): number => Math.sin((x * Math.PI) / 2);
const sineInOut = (x: number): number => (1 - Math.cos(x * Math.PI)) / 2;
const inOut2 = (x: number): number => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
/** Up to 1 over `rise`, then back to 0 over `fall`: something that gives and comes back. */
const bump = (t: number, rise: number, fall: number): number =>
  t <= 0 ? 0 : t < rise ? sineOut(t / rise) : 1 - sineInOut(span(t, rise, fall));

/** Where the hand is as the lid lets go: on its pull, at the seam's far end. */
export function handLetGo(): Vec3 {
  const rest = handRest();
  const k = (W / 2 - rest.x) / (TEAR.handEnd.x - rest.x);
  return {
    x: W / 2,
    y: rest.y + (tearY + TEAR.handEnd.y - rest.y) * k,
    z: rest.z + (TEAR.handEnd.z - rest.z) * k,
  };
}

export interface PutAway {
  /** Seconds the whole move takes, its last shiver included. */
  duration: number;
  /** The moments its sound answers, in seconds from the start. */
  marks: {
    /** The stack is seen to go into the mouth. */
    slide: number;
    /** It lands in the pack. */
    landed: number;
    /** The seam closes through each twelfth of its length, from the far end. */
    seam: number[];
    /** The seam is whole: the pack can be turned, pressed and torn again. */
    whole: number;
  };
  /** Takes the rig over from the hand: call once, before the first `apply`. */
  begin: () => void;
  /** Places everything for the moment `t` seconds in. */
  apply: (t: number) => void;
}

/** When a put-away's beats fall, seconds from its start: the same for every hand and viewport. */
function beats() {
  const P = PUT_AWAY;
  const landed = P.slideAt + P.slide;
  // The lid lands on a shut mouth, and the seam closes from there.
  const zipAt = Math.max(P.lidAt + P.lid, P.mouthAt + P.mouth);
  // When the seam has closed back to `p` of its length: the inverse of the
  // hand's run (sine out), plus the lag of the hand behind its target.
  const closedTo = (p: number): number =>
    zipAt + P.zip * (2 / Math.PI) * Math.asin(((W - PINCH) * (1 - p)) / W) + 2 / TEAR.handFollow;
  const seam = Array.from({ length: TWELFTHS - 1 }, (_, k) =>
    closedTo((TWELFTHS - 1 - k) / TWELFTHS),
  );
  const whole = closedTo(0);
  const duration = Math.max(
    zipAt + P.zip,
    whole + P.shiver.in + P.shiver.out,
    landed + P.give.in + P.give.out,
  );
  // The stack is seen to go once it has covered a tenth of its way in.
  const slide = P.slideAt + P.slide * 0.1 ** (1 / P.slidePower);
  return { landed, zipAt, whole, duration, marks: { slide, landed, seam, whole } };
}

/** The moments a put-away's sound answers, without a scene to plan one for (development: the sound lab). */
export const putAwayMarks = (): PutAway["marks"] => beats().marks;

/**
 * A put-away of the cards as they stand (`from`: their poses, a hover's lift
 * included) into the pack at its place for `vp`.
 */
export function planPutAway(rig: Rig, vp: Viewport, from: Pose[]): PutAway {
  const P = PUT_AWAY;
  const pack = packPose(vp);

  // Preserve the actual order, including a phone fan between two cards.
  // Rotate their common plane while they close, so corners never cross.
  const slots = depthOrder(from, pack);
  const up = packUp(pack);
  const home = slots.map((slot) => stackPose(slot, pack));
  const flip = rig.flip.map((f) => f.v);
  const grab = rig.grab.map((g) => g.v);
  const fade = rig.opacity.map((o) => o.v);
  const rest = handRest();
  const letGo = handLetGo();

  const { landed, zipAt, whole, duration, marks } = beats();

  const apply = (time: number): void => {
    const t = rig.tear;
    rig.resealing = time < whole;
    // Pouch distance is already quadratic in withdrawal. It brakes
    // just as the falling stack accelerates through the mouth.
    rig.withdraw = 1 - span(time, P.slideAt, P.slide);
    rig.pouchOpacity = 1;
    rig.transfer = 0;
    const turn = inOut2(span(time, 0, P.turn));
    const slide = span(time, P.slideAt, P.slide) ** P.slidePower;
    const above = P.above * pack.s * (1 - slide);
    const faced = 1 - inOut2(span(time, 0, P.face));
    const shown = out3(span(time, 0, P.show));
    for (let i = 0; i < from.length; i++) {
      const u = span(time, slots[i] * P.stagger, P.gather);
      const collect = 1 - (1 - u) ** 3 * (1 + 3 * u);
      const card = rig.cards[i];
      Object.assign(card, gatherPose(from[i], home[i], pack, collect, turn, 0, turn));
      card.x += up.x * above * collect;
      card.y += up.y * above * collect;
      card.z += up.z * above * collect;
      // A card held turned, or set aside and dimmed, comes back as it travels.
      rig.flip[i].v = flip[i] * faced;
      rig.grab[i].v = grab[i] * faced;
      rig.opacity[i].v = fade[i] + (1 - fade[i]) * shown;
    }

    // It lands: the pack gives under it and comes back.
    rig.give.v = bump(time - landed, P.give.in, P.give.out);

    // The mouth shuts behind it; the lid flies back in.
    t.mouth = 1 - inOut2(span(time, P.mouthAt, P.mouth));
    t.flight = 1 - span(time, P.lidAt, P.lid);

    // The seam closes: the hand lays the strip back down, at the lid's own
    // pace where it lands and slowing to the corner.
    const zip = sineOut(span(time, zipAt, P.zip));
    t.handTarget.x = letGo.x + (rest.x - letGo.x) * zip;
    t.handTarget.y = letGo.y + (rest.y - letGo.y) * zip;
    t.handTarget.z = letGo.z + (rest.z - letGo.z) * zip;
    // The torn edge keeps its highlight until the seam has closed over it,
    // and the film shivers once as it does.
    t.edge = 0.3 * (1 - span(time, zipAt, whole - zipAt));
    t.recoil = P.shiver.level * bump(time - whole, P.shiver.in, P.shiver.out);
  };

  const begin = (): void => {
    const t = rig.tear;
    rig.cardsInPack = true;
    t.holding = false;
    t.autoRun = false;
    t.handTarget = { ...letGo };
    t.hand = { ...letGo };
    t.handVelocity = { x: 0, y: 0, z: 0 };
    t.progress = 1;
    t.relid = true;
    apply(0);
  };

  return { duration, marks, begin, apply };
}
