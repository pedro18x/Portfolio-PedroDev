/**
 * The put-away (PUT_AWAY in tunables.ts): the opening run backward. The hand
 * closes into a stack above the pack's place while the open wrapper comes up
 * from below the frame; the stack slides in through the mouth and the pack
 * gives as it lands; the mouth shuts, the lid flies back along the path it
 * left by, and the seam closes from its far end to the corner it was pinched
 * at.
 *
 * One function of time places everything. So the move can be finished from
 * wherever it stands at any pace (the pack opened again before it ended),
 * and no beat depends on a value another one left behind.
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
/**
 * Off from rest, quickest a quarter of the way through, then a long soft
 * landing. A plain ease-out leaves at its top speed: across a hand's width
 * that is a quarter of the way on the first frame, which reads as a jump.
 */
const gathered = (x: number): number => 1 - (1 - x ** 1.5) ** 3;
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
  const up = packUp(pack);
  // The stack keeps the order the cards lie in now, so no two trade places
  // on the way; they take their own places once the pack is shut over them.
  const slot = depthOrder(from, pack);
  const seat = from.map((_, i) => stackPose(slot[i], pack));
  const home = from.map((_, i) => stackPose(i, pack));
  const flip = rig.flip.map((f) => f.v);
  const grab = rig.grab.map((g) => g.v);
  const fade = rig.opacity.map((o) => o.v);
  const rest = handRest();
  const letGo = handLetGo();

  const { landed, zipAt, whole, duration, marks } = beats();

  const apply = (time: number): void => {
    const t = rig.tear;
    rig.resealing = time < whole;
    // The wrapper comes up from below the frame, quick at first and slowing
    // into its place: the way it fell, backward.
    const rise = span(time, P.wrapperAt, P.wrapper);
    rig.withdraw = (1 - rise) * (1 - rise);
    rig.pouchOpacity = 1;

    // The stack: gathered above its place, then in through the mouth.
    const above = P.above * pack.s * (1 - span(time, P.slideAt, P.slide) ** P.slidePower);
    const turn = gathered(span(time, 0, P.turn));
    const depth = gathered(span(time, 0, P.gather));
    const faced = 1 - inOut2(span(time, 0, P.face));
    const shown = out3(span(time, 0, P.show));
    const shut = time >= whole;
    for (let i = 0; i < from.length; i++) {
      const place = shut ? home[i] : seat[i];
      const to = {
        ...place,
        x: place.x + up.x * above,
        y: place.y + up.y * above,
        z: place.z + up.z * above,
      };
      const u = gathered(span(time, 0, P.gather + slot[i] * P.stagger));
      Object.assign(rig.cards[i], gatherPose(from[i], to, pack, u, turn, 0, depth));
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
