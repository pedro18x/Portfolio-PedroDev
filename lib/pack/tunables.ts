/**
 * Every tunable value of the pack experience, named and with units.
 * World units are centimetres at the z = 0 plane (a card is 6.3 × 8.8).
 */
export const CARD = {
  width: 6.3, // cm
  height: 8.8, // cm
  thickness: 0.05, // cm; real stock is ~0.03, slightly thicker reads better
  cornerRadius: 0.3, // cm
  /** Texture pixels per centimetre for card faces. */
  texturePxPerCm: 100,
};

export const PACK = {
  width: 7.0, // cm (design: 70 × 100 mm at 8 px/mm)
  height: 10.0, // cm
  /** Height of the crimped seal at the bottom (zigzag + crimp band). */
  sealHeight: 0.7, // cm
  /** Height of the printed tear strip below the top crimp. */
  stripHeight: 0.5, // cm
  /**
   * The lid = top crimp (0.7) + the upper half of the tear strip, torn off
   * along the printed dashed line 0.95 cm below the top edge.
   */
  lidHeight: 0.95, // cm
  /** How far each lip of the mouth bows out once the lid is gone. */
  gape: 1.05, // cm
  /** Low dome of the front sheet around the card stack (a tight booster, not a pillow). */
  inflation: 0.2, // cm
  /** Fraction of the belly on the back sheet (the fin seal keeps it flatter). */
  backInflation: 0.8,
  segmentsX: 56,
  segmentsY: 80,
  /** Columns along the strip (a tear front needs a fine grid to run smoothly). */
  stripSegmentsX: 84,
  stripSegmentsY: 6,
};

/** The tear: a hand pinches the strip's left corner and pulls it across. */
export const TEAR = {
  /** cm above the face where the hand plane sits (the pointer moves in it). */
  handZ: 1.0,
  /** Largest fold behind the tear front, cm (the film doubles back over the front). */
  bend: 0.6,
  /** Torsion of the detached ribbon at its free end, radians. */
  twist: 1.1,
  /** Critical spring response, per second: carries velocity with about 22 ms of tracking lag. */
  handFollow: 90,
  /** Tear progress that commits the opening on release. */
  commit: 0.58,
  /** Hand speed along the seam (cm/s) that commits regardless of progress. */
  flick: 22,
  /** Progress at which the strip lets go in the hand during a drag. */
  finish: 0.985,
  /** Where the hand ends after commitment, in pack units. */
  handEnd: { x: 5.4, y: 1.4, z: 1.6 },
};

export const CAMERA = {
  fov: 24, // degrees
  distance: 34, // cm from the z = 0 plane
};

/**
 * The opening scene: one continuous product shot from the whole suspended
 * pack in a thin side profile to the interactive framing. Seconds from
 * visual readiness; every beat is a label on one timeline.
 */
export const ENTRANCE = {
  /**
   * Beat starts (s), from the cut to the live scene. `ready` is the hand-over
   * to interactive control. The reveal starts at the cut: the side profile
   * shows almost no face, so any wait before the turn reads as a frozen page.
   * It starts from rest, though: the still's push-in (`preroll`) is already
   * moving the frame, and a turn that jumped to speed at the cut read as the
   * shot starting late. The settle overlaps the reveal's tail, so the shot
   * lands instead of pausing and then nodding.
   */
  beats: { material: 0, light: 0, reveal: 0, sway: 1.35, weight: 1.6, invite: 2.0, ready: 2.5 },
  /** How long the pull-back (reveal) and the settle (weight) take, from their beats. */
  revealDuration: 2.4,
  weightDuration: 0.9,
  /** Short, so the highlight peaks at 0.5 s while the face is still steep to the eye (where film flashes). */
  lightDuration: 1.0,
  /** The drift of the first beat: a slow move that eases in at the cut, under the still's push-in. */
  driftDuration: 1.15,
  /**
   * A camera arc during the pull-back. Both ends meet their authored framing
   * exactly. Negative yaw swings toward the front, with the turn: +18 swung
   * back around the side and held the first 0.3 s at a sliver.
   */
  arc: { yaw: -10, lift: 0.055 },
  /**
   * The shot's start, per composition. `target` is the point on the pack the
   * camera looks at (pack-local cm; +x is the pack's right, +y its top).
   * `eye` is the direction from that point to the camera in pack-local
   * space (turned with the pack); `distance` is in pack heights.
   */
  desktop: {
    target: { x: 0, y: 0.1, z: 0.1 },
    eye: { x: 1, y: 0.1, z: 0.12 },
    distance: 3.8,
  },
  mobile: {
    target: { x: 0.3, y: 0.1, z: 0.1 },
    eye: { x: 1, y: 0.1, z: 0.12 },
    distance: 6.0,
  },
  /**
   * The pack at frame one, relative to its rest: turned further toward its
   * folded side, tipped a little, higher and off the wall. Angles in degrees,
   * offsets in pack heights (dx, dy) and cm (dz).
   */
  start: { turn: -26, pitch: 12, roll: -10, dx: 0.02, dy: 0.05, dz: 1.1 },
  /**
   * The first beat's own motion, easing in and out: the eye slides along the
   * crimp toward the corner (cm, pack-local x), the pack turns a little
   * further and the camera dollies 3%.
   */
  drift: { pan: 0.55, turn: -3.5, dolly: 0.03 },
  /** Weight: the drop to the rest height (pack heights), the pitch of the one damped nod (degrees). */
  settle: { drop: 0.045, out: 0.9, nod: 1.6 },
  /**
   * Studio reflection: how far the environment is turned at frame one
   * (degrees, about vertical) and how far it turns during the light beat,
   * so the studio's tall panel slides across the crimp and the pouch.
   */
  env: { spin: 30, sweep: 38 },
  /**
   * The grazing light: a narrow source placed each frame where the studio
   * would put it to throw a highlight along the surface being looked at,
   * the crimp first (its ridges tilt up toward the seal), then the pouch
   * below it. `tilt` is the surface normal's pitch at the sweep's start and
   * end (degrees, toward the top edge); `across` its yaw (toward the fold).
   */
  graze: {
    tilt: { from: 24, to: -10 },
    across: { from: 36, to: -6 },
    peak: 1.2,
    rest: 0.24,
    /** Where the light rests after the scene: a faint rim on the strip from up and to the right. */
    restDirection: { x: 0.35, y: 0.75, z: 0.55 },
  },
  /** Shadow softness (VSM radius drive) at frame one and just before the settle. */
  shadow: { start: 0.85, lifted: 0.45 },
  /** A press or a key during the sequence finishes it from where it is. */
  earlySettle: 0.32,
  /**
   * The still's push-in. The page shows the shot's first frame while the
   * scene loads (0.3 s on a fast laptop, seconds on a phone), and a frozen
   * frame followed by a shot that starts at speed read as stuck, then
   * started. So the still moves from its first paint: a slow lens zoom about
   * the frame's centre (CSS, on the compositor, so loading cannot stall it),
   * and the scene takes the same zoom over on the same pixels at the cut,
   * then hands it back to 1 over the reveal. `zoom` is the zoom reached at
   * the end of `duration` (s) along `ease` (a cubic-bezier): 2.8 % in the
   * first second, then gentler and gentler (1 % a second at 3 s, 0.5 % at
   * 5 s) so a slow phone load still sees it move; at rest only by 8 s.
   */
  preroll: { zoom: 0.08, duration: 8, ease: [0.12, 0.4, 0.35, 1] as const },
};

/** The still's push-in as CSS: the keyframes and the rule that runs them, from `ENTRANCE.preroll`. */
export const PREROLL_CSS = (() => {
  const p = ENTRANCE.preroll;
  return (
    `@keyframes pack-preroll{from{transform:translateX(-50%) scale(1)}to{transform:translateX(-50%) scale(${1 + p.zoom})}}` +
    `.pack-poster-motion img{animation:pack-preroll ${p.duration}s cubic-bezier(${p.ease.join(",")}) both}`
  );
})();

/**
 * The sealed pack at rest never quite stops: a slow sway carried out of the
 * opening scene's settle. Four sines with unrelated periods (s), so the
 * motion never visibly loops. Angles in degrees; float in pack heights.
 * Each starts in the direction the scene ends moving: still turning toward
 * the front, still sinking.
 */
export const IDLE = {
  turn: 2.2,
  nod: 1.1,
  lean: 0.5,
  float: 0.018,
  periods: { turn: 7.4, nod: 5.9, lean: 9.1, float: 4.6 },
  /** Seconds to fade in (from the settle, or after a put-away) and out (a new phase). */
  fadeIn: 1.5,
  fadeOut: 0.25,
  /** Per-second rate at which the sway gives way to a hand on the pack, and comes back after. */
  yieldRate: 8,
  returnRate: 1.5,
};

/** Gesture thresholds (CSS px unless noted). */
export const GESTURE = {
  /** Movement below this is a tap, above it a drag. */
  dragThreshold: 8,
  /** Clicks within this window after a drag are ignored. */
  clickSuppressMs: 400,
  /** Horizontal swipe distance (px) that changes hand focus on mobile. */
  swipeDistance: 35,
  /** Finger speed (px per ms) that changes focus regardless of distance: a flick is enough. */
  flickVelocity: 0.11,
};

/** The trackball spin of the sealed pack. */
export const SPIN = {
  /** Radians of rotation per CSS px of drag. */
  perPx: 0.0075,
  /** Angular velocity decay per second (higher = stops sooner). */
  decay: 2.6,
  /** Below this angular speed (rad/s) the spin is considered settled. */
  rest: 0.02,
  /** Dot product of the pack's +Z with the camera axis above which it counts as front-facing. */
  frontFacing: 0.75,
  /** Seconds to ease a rotated pack back to the front before opening. */
  returnDuration: 0.3,
};

/** Tilt in degrees. */
export const TILT = {
  card: 12,
  /** Exponential damping rate per second (higher = snappier). */
  damping: 9,
};

/** Choreography timings in seconds (GSAP). */
export const TIMING = {
  /** Automatic tear (tap, button, keyboard): the hand crosses the seam. */
  autoTear: 0.62,
  /** After a drag commits: the rest of the seam rips. */
  tearRun: 0.24,
  /** The pouch's recoil after the strip lets go. */
  recoil: 0.55,
  /** Flight of the detached strip out of frame. */
  flight: 1.05,
  mouth: 0.46,
  rise: 0.72,
  riseStagger: 0.03,
  withdraw: 0.6,
  /** Clear of the wrapper, the stack comes down into the frame over this plus 0.2 s, then fans. */
  stackPause: 0.26,
  fan: 0.62,
  fanStagger: 0.05,
  pickup: 0.48,
  putBack: 0.48,
  flip: 0.45,
  /** A hovered card's lift; its neighbours' spread takes 0.04 s longer, as a reaction. */
  hover: 0.24,
  /** A card losing hover sinks back faster than the next one rises (exits beat entrances). */
  hoverOut: 0.16,
  step: 0.48,
  /** The chosen card flying into the camera until its paper is the page. */
  unfold: 0.5,
  /** Cap on any move a key started: keys should not wait on pointer-paced motion. */
  keyboard: 0.22,
  /** Cap on the settle after a swipe: the cards are already most of the way. */
  gestureSettle: 0.3,
  reducedMotion: 0.2,
};

export const EASE = {
  out: "power3.out",
  inOut: "power2.inOut",
  fan: "power3.out",
  /** A turn answers the press: it leaves at speed and lands softly. */
  flip: "power2.out",
};

/** Hand hover and drag-to-flip feel. */
export const HAND = {
  /** World units a hovered card lifts. */
  hoverLift: 0.55,
  /** World units a hovered card comes toward the camera (fixes overlap order). */
  hoverForward: 1.0,
  /**
   * Seconds a newly hovered card waits before it comes in front. Its lift
   * starts at once; only the change of overlap waits, so the card it passes
   * over has already sunk back instead of being swapped under while still up.
   */
  hoverFrontDelay: 0.07,
  /** How far neighbours slide away from a hovered card (world units, first neighbour). */
  hoverSpread: 0.45,
  /** CSS px of drag for one half turn, on either axis (a grabbed card turns freely). */
  flipDragPx: 260,
  /** Seconds the flip keeps turning after release, per unit of velocity. */
  flipMomentum: 0.06,
  /** Seconds for the snap to the nearest face after a drag with a whole half turn left... */
  flipSnap: 0.5,
  /** ...and with almost nothing left: the snap scales with the angle that remains. */
  flipSnapMin: 0.2,
  /** How far past either end the fan can be pulled, as a fraction of the neighbour gap. */
  overdrag: 0.5,
};

/** Breakpoint below which the hand becomes a centred carousel. */
export const MOBILE_MAX_WIDTH = 600;
