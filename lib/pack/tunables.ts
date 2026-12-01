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
  /** Torsion of the detached ribbon at its free end, radians: a hint, so it is not a plank (1.1 read as a swirl). */
  twist: 0.25,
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
 * pack seen at three quarters to the interactive framing. Seconds from
 * visual readiness; every beat is a label on one timeline.
 */
export const ENTRANCE = {
  /**
   * Beat starts (s), from the cut to the live scene. `ready` is the hand-over
   * to interactive control. The reveal starts at the cut: any wait before the
   * turn reads as a frozen page.
   * It starts from rest, though: the still's push-in (`preroll`) is already
   * moving the frame, and a turn that jumped to speed at the cut read as the
   * shot starting late. The settle runs under the turn (from 0.8 s, easing
   * out, so most of it is done before the camera slows): started at 2.1 s,
   * after the turn had nearly stopped, it was a second move, the pack sinking
   * about 30 px and shrinking 3 % (a bob, not a landing).
   */
  beats: { material: 0, light: 0, reveal: 0, sway: 1.8, weight: 0.8, invite: 2.6, ready: 3.1 },
  /** How long the pull-back (reveal) and the settle (weight) take, from their beats. */
  revealDuration: 3.0,
  weightDuration: 1.6,
  /** Long enough that the highlight travels across the film as the pack turns (at 1 s it flashed once). */
  lightDuration: 1.6,
  /** The drift of the first beat: a slow move that eases in at the cut, under the still's push-in. */
  driftDuration: 1.4,
  /**
   * A camera arc during the pull-back. Both ends meet their authored framing
   * exactly. Negative yaw swings toward the front, with the turn.
   */
  arc: { yaw: -10, lift: 0.055 },
  /**
   * The shot's start, per composition. `target` is the point on the pack the
   * camera looks at (pack-local cm; +x is the pack's right, +y its top).
   * `eye` is the direction from that point to the camera in pack-local
   * space (turned with the pack); `distance` is in pack heights.
   */
  // About 53 degrees off the face, a little from above, and further than the
  // rest so the pack comes toward the visitor. It began edge-on (eye x 1,
  // z 0.12), tipped 12 and rolled 10 degrees: for the 1.5 s before the scene
  // could render, the page showed a thin tilted sliver, and Pedro (2026-11-13):
  // "the boosterpack is tilted in this weird state that its ugly".
  desktop: {
    target: { x: 0, y: 0.1, z: 0.1 },
    eye: { x: 0.8, y: 0.12, z: 0.6 },
    distance: 4.2,
  },
  // (On a phone a little nearer the face: at 53 degrees the narrow pack read as a book's spine.)
  mobile: {
    target: { x: 0, y: 0.1, z: 0.1 },
    eye: { x: 0.72, y: 0.12, z: 0.69 },
    distance: 6.4,
  },
  /**
   * The pack at frame one, relative to its rest: turned a little further,
   * barely tipped, higher and off the wall. Angles in degrees, offsets in
   * pack heights (dx, dy) and cm (dz).
   */
  start: { turn: -14, pitch: 5, roll: -3, dx: 0.02, dy: 0.04, dz: 1.1 },
  /**
   * The first beat's own motion, easing in and out: the eye slides a little
   * along the crimp (cm, pack-local x), the pack turns a little further and
   * the camera dollies 3%.
   */
  drift: { pan: 0.2, turn: -2, dolly: 0.03 },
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
  /**
   * How the still arrives: a focus pull. It is solid within `fade` (s) while
   * still soft (`blur`, px), and the lens racks it sharp over `duration` (s),
   * holding soft a moment, then settling into focus (a 0.9 s fade under the
   * blur read as a pale ghost, a dissolve rather than a lens). It starts when
   * the image has decoded, not at the first paint (STILL_READY_JS: over 3G
   * the image lands seconds later, after the pull had run). On the compositor
   * with the push-in, and the cut to the live scene waits for it, so the
   * scene never lands on a soft or half-faded still. Without it the pack was
   * simply there, already moving ("BOOM").
   */
  appear: { duration: 1.4, fade: 0.3, blur: 12 },
};

/**
 * The still's arrival and push-in as CSS, from `ENTRANCE.appear` and
 * `ENTRANCE.preroll`. Declared together, in the poster's own markup, so the
 * two start on the same frame, and held on their first frame until the image
 * is in (`html[data-pack-still]`, set by STILL_READY_JS).
 */
export const PREROLL_CSS = (() => {
  const p = ENTRANCE.preroll;
  const a = ENTRANCE.appear;
  return (
    `@keyframes pack-preroll{from{transform:translateX(-50%) scale(1)}to{transform:translateX(-50%) scale(${1 + p.zoom})}}` +
    `.pack-poster-motion img{animation:pack-preroll ${p.duration}s cubic-bezier(${p.ease.join(",")}) both}` +
    `@keyframes pack-fade{from{opacity:0}to{opacity:1}}` +
    `@keyframes pack-focus{from{filter:blur(${a.blur}px)}to{filter:blur(0)}}` +
    `.pack-poster-motion{animation:pack-fade ${a.fade}s cubic-bezier(0.23,1,0.32,1) both,pack-focus ${a.duration}s cubic-bezier(0.65,0,0.35,1) both}` +
    `html:not([data-pack-still]) .pack-poster-motion,html:not([data-pack-still]) .pack-poster-motion img{animation-play-state:paused}`
  );
})();

/**
 * Marks <html data-pack-still> once the opening still's image has decoded, so
 * its arrival (PREROLL_CSS) starts from the image, not from the first paint:
 * over 3G the image lands seconds later, and the pull had already run.
 * Inline in the poster's markup, it runs as the HTML is parsed. A failed
 * image releases it too (nothing to show, nothing to wait for).
 */
export const STILL_READY_JS =
  "(function(){var d=document.documentElement,i=document.querySelector('.pack-poster-motion img');" +
  "function go(){d.dataset.packStill='1'}function ok(){i.decode?i.decode().then(go,go):go()}" +
  "if(!i)return go();if(i.complete)ok();else{i.addEventListener('load',ok);i.addEventListener('error',go)}})()";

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
  /** Flight of the detached strip out of frame: up and out along the pull. */
  flight: 0.55,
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

/**
 * The page's UI curve (`--ease-strong` in app/globals.css) for the HTML
 * layer's WAAPI calls, which cannot read a CSS variable. Change the two
 * together.
 */
export const CSS_EASE_STRONG = "cubic-bezier(0.23, 1, 0.32, 1)";

/** Hand hover and drag-to-flip feel. */
export const HAND = {
  /** World units a hovered card lifts. */
  hoverLift: 0.55,
  /**
   * A hovered card stays in its place in the fan, under the card on its
   * right and over the one on its left, as in a real hand: it never changes
   * places with them (coming forward over them and back through them read
   * as cards passing through cards). The card on its right slides off it by
   * this fraction of a card's width: it covers 0.224 at rest, up to 0.29
   * once the card is lifted along its tilt.
   */
  hoverPartRight: 0.3,
  /** The card on its left eases away too (fraction of a card's width), so the hand opens around it. */
  hoverPartLeft: 0.1,
  /** CSS px of drag for one half turn, on either axis (a grabbed card turns freely). */
  flipDragPx: 260,
  /** Seconds the flip keeps turning after release, per unit of velocity. */
  flipMomentum: 0.06,
  /** Seconds for the snap to the nearest face after a drag with a whole half turn left... */
  flipSnap: 0.5,
  /** ...and with almost nothing left: the snap scales with the angle that remains. */
  flipSnapMin: 0.2,
  /** How far past either end a phone's fan can be pulled, in cards. */
  overdrag: 0.5,
  /** Milliseconds for a fan caught mid-step to come under the finger. */
  grabEase: 70,
};

/** Breakpoint below which the hand becomes a centred carousel. */
export const MOBILE_MAX_WIDTH = 600;
/**
 * Stages at most this tall (a landscape phone) set the hint and the calendar's
 * range beside the bottom row, not above it. The same 480 px as the
 * `max-height: 480px` rules in globals.css.
 */
export const SHORT_SCREEN_MAX_HEIGHT = 480;
