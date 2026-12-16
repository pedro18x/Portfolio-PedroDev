/**
 * UI sounds: semantic cues from uisfx, synthesized locally with Web Audio (no
 * audio files), played on state transitions and a few HTML moments, never
 * from pointer handlers. Rules: nothing before the first trusted gesture
 * (browsers refuse it anyway, so the entrance stays silent), nothing on hover,
 * focus or the calendar's days, keys sound like gestures, and a sound answers
 * what is seen when it is seen: a landing at the landing. How loud each plays
 * is in sound-levels.ts.
 */
import {
  createUISFX,
  type CueName,
  type PackName,
  type PlayOptions,
  type UISFXPlayer,
} from "uisfx";
import { BACK_RATE, gainFor, MASTER, MIX, riffleRate, type Hit } from "./sound-levels";
import type { PackState } from "./state";
import { MOBILE_MAX_WIDTH, TIMING } from "./tunables";

export const SOUND = {
  /** "zen": paper folds, soft brush, warm wood. Dev: `?sound=<pack>` auditions another. */
  pack: "zen" as PackName,
  /** Master volume; the mix (sound-levels.ts) is measured against it. */
  volume: MASTER,
  enabledByDefault: true,
  /** localStorage key for the visitor's choice: "on" | "off". */
  storageKey: "pack-sound",
} as const;

const PACKS: readonly PackName[] = [
  "minimal",
  "soft",
  "glass",
  "arcade",
  "mechanical",
  "organic",
  "dreamy",
  "scifi",
  "rubber",
  "cinematic",
  "studio",
  "zen",
];

let player: UISFXPlayer | null = null;
let warming = false;
let muting = 0;

/** Development only: `?sound=<pack>` auditions another sound pack. */
function devPack(): PackName | null {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return null;
  const wanted = new URLSearchParams(window.location.search).get("sound");
  return wanted && (PACKS as readonly string[]).includes(wanted) ? (wanted as PackName) : null;
}

function storedChoice(): boolean | null {
  try {
    const v = localStorage.getItem(SOUND.storageKey);
    return v === "on" ? true : v === "off" ? false : null;
  } catch {
    return null;
  }
}

/** The one player, created on first use in the browser. */
export function soundPlayer(): UISFXPlayer | null {
  if (typeof window === "undefined") return null;
  if (!player) {
    player = createUISFX({
      pack: devPack() ?? SOUND.pack,
      volume: SOUND.volume,
      enabled: storedChoice() ?? SOUND.enabledByDefault,
    });
  }
  return player;
}

let warmed = false;

/**
 * Starts the browser's audio output early, without an AudioContext: a muted
 * blip of silence, which media may play without a gesture. Otherwise
 * Chrome's first AudioContext opens its audio service inside the gesture
 * that unlocks sound, and that press (the first touch of the seal) froze the
 * tear for about 100 ms; after this it costs 1 ms, still 3 ms half a minute
 * later (measured). Nothing is audible and no AudioContext exists before the
 * gesture. Skipped on iOS (its audio session belongs to the visitor's own
 * music) and when the visitor turned sound off.
 */
export function warmAudio(): void {
  if (typeof window === "undefined" || warmed) return;
  warmed = true;
  if ((storedChoice() ?? SOUND.enabledByDefault) === false) return;
  const ios =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return;
  try {
    // 50 ms of silence: a mono 16-bit WAV at 48 kHz, built here (no file).
    const n = 2400;
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const tag = (at: number, s: string) =>
      [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
    tag(0, "RIFF");
    v.setUint32(4, 36 + n * 2, true);
    tag(8, "WAVE");
    tag(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 48000, true);
    v.setUint32(28, 96000, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    tag(36, "data");
    v.setUint32(40, n * 2, true);
    const url = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
    const blip = new Audio(url);
    blip.muted = true;
    blip
      .play()
      .catch(() => {})
      .finally(() => setTimeout(() => URL.revokeObjectURL(url), 1000));
  } catch {
    /* no warm-up: the first gesture pays for the audio service instead */
  }
}

/**
 * Call from every trusted gesture. The first one unlocks sound; a later one
 * takes it back after a call, Siri or the lock screen interrupted it (iOS
 * leaves the context stopped, and only a gesture may start it again). With
 * sound off nothing is opened.
 */
export function unlockSound(): void {
  const p = soundPlayer();
  if (!p || !p.isEnabled()) return;
  p.unlock()
    .then((ok) => {
      if (!ok || warming) return;
      warming = true;
      warmCues(p);
    })
    .catch(() => {});
}

/**
 * A cue is synthesised on the main thread the first time it plays, which can
 * cost a frame at the very moment it answers. Every cue in the mix is
 * rendered ahead, one per idle moment, once sound is unlocked. On a phone the
 * unlocking gesture is the tap that opens the pack, so all of it landed on
 * the opening (about 100 ms of synthesis here, four times that on a phone):
 * the opening's own cues go first, and the rest wait until it has played.
 */
function warmCues(p: UISFXPlayer): void {
  const opening = Object.values(MOMENTS).map((m) => m.hit.cue);
  const first = Array.from(new Set(opening));
  const rest = Array.from(new Set(Object.values(MIX).map((h: Hit) => h.cue))).filter(
    (cue) => !first.includes(cue),
  );
  const later = (fn: () => void) => {
    if (typeof window.requestIdleCallback === "function")
      window.requestIdleCallback(fn, { timeout: 500 });
    else setTimeout(fn, 50);
  };
  const run = (queue: CueName[], then?: () => void) => {
    const next = () => {
      const cue = queue.shift();
      if (!cue) return then?.();
      p.preload([cue])
        .catch(() => {})
        .finally(() => later(next));
    };
    later(next);
  };
  run(first, () => setTimeout(() => run(rest), WARM_REST_AFTER_MS));
}

/** The opening lasts about four seconds from its first gesture; the other cues are rendered after it. */
const WARM_REST_AFTER_MS = 5000;

function playSound(cue: CueName, options?: PlayOptions): void {
  const p = soundPlayer();
  if (!p || !p.isEnabled()) return;
  try {
    p.play(cue, options);
  } catch {
    /* a sound is never worth an error */
  }
}

/** Plays a hit of the mix. */
export function playHit(h: Hit, options?: PlayOptions): void {
  playSound(h.cue, { volume: gainFor(h.cue, h.lufs), playbackRate: h.rate, ...options });
}

export function soundEnabled(): boolean {
  return soundPlayer()?.isEnabled() ?? storedChoice() ?? SOUND.enabledByDefault;
}

/** The toggle: on plays its own confirmation; off lets the "off" cue finish first. */
export function setSoundEnabled(on: boolean): void {
  const p = soundPlayer();
  if (!p) return;
  try {
    localStorage.setItem(SOUND.storageKey, on ? "on" : "off");
  } catch {
    /* no storage: the choice lasts the session */
  }
  if (on) {
    muting++;
    p.setEnabled(true);
    playHit(MIX.toggleOn);
    return;
  }
  const token = ++muting;
  const { cue: off, lufs } = MIX.toggleOff;
  const cue = p.play(off, { volume: gainFor(off, lufs) });
  const mute = () => {
    if (token === muting) p.setEnabled(false);
  };
  if (cue) cue.ended.then(mute, mute);
  else mute();
}

/**
 * The opening and the put-away are scored on their timelines, not on state
 * changes: one physical event, every sound answering something visible, all
 * in the cards' own vocabulary (movement, selection, input) so the sequence
 * reads as one language with the hand. Development only: `?cue=tick:typing,
 * seal:release` overrides a moment, `?soundlab=1` shows the lab. Production
 * plays the mix.
 */
export type Moment = "grip" | "tick" | "seal" | "rise" | "fan" | "release";

interface MomentSpec {
  label: string;
  /** When it plays. */
  when: string;
  hit: Hit;
  candidates: readonly CueName[];
}

export const MOMENTS: Record<Moment, MomentSpec> = {
  grip: {
    label: "Grip",
    when: "the hand pinches the strip's corner",
    hit: MIX.grip,
    candidates: ["drag-start", "press", "long-press", "focus"],
  },
  tick: {
    label: "Seam",
    when: "every twelfth of the seam torn, following the hand, rising in pitch",
    hit: MIX.tick,
    candidates: ["typing", "hover", "progress-step", "seek", "check"],
  },
  seal: {
    label: "Seal gives",
    when: "the last of the seam rips and the strip lets go",
    hit: MIX.seal,
    candidates: ["snap", "release", "drop", "reorder", "open"],
  },
  rise: {
    label: "Stack rises",
    when: "the cards slide up through the mouth",
    hit: MIX.rise,
    candidates: ["swipe", "drag-start", "seek", "hover"],
  },
  fan: {
    label: "Fan",
    when: "each card lands in the hand, five in a riffle (the hand's own cue)",
    hit: MIX.fan,
    candidates: ["select", "reorder", "check", "hover", "typing"],
  },
  release: {
    label: "Tear abandoned",
    when: "the strip is let go before the seam commits and lies back down",
    hit: MIX.release,
    candidates: ["release", "cancel", "undo", "drop", "deselect"],
  },
};

const momentOverrides: Partial<Record<Moment, CueName>> = {};
let urlOverridesRead = false;

function readUrlOverrides(): void {
  if (urlOverridesRead || process.env.NODE_ENV === "production" || typeof window === "undefined")
    return;
  urlOverridesRead = true;
  const raw = new URLSearchParams(window.location.search).get("cue");
  if (!raw) return;
  for (const part of raw.split(",")) {
    const [m, c] = part.split(":");
    const spec = MOMENTS[m as Moment];
    if (spec && c && (spec.candidates as readonly string[]).includes(c))
      momentOverrides[m as Moment] = c as CueName;
  }
}

export function momentCue(moment: Moment): CueName {
  readUrlOverrides();
  return momentOverrides[moment] ?? MOMENTS[moment].hit.cue;
}

/** A moment's hit, with the lab's cue when it chose another. */
const hitFor = (moment: Moment): Hit => ({ ...MOMENTS[moment].hit, cue: momentCue(moment) });

/** Development only: the lab sets a moment's cue for this page and writes it to the URL. */
export function setMomentCue(moment: Moment, cue: CueName): void {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return;
  readUrlOverrides();
  momentOverrides[moment] = cue;
  const url = new URL(window.location.href);
  const parts = (Object.keys(MOMENTS) as Moment[])
    .filter((m) => momentOverrides[m] && momentOverrides[m] !== MOMENTS[m].hit.cue)
    .map((m) => `${m}:${momentOverrides[m]}`);
  if (parts.length) url.searchParams.set("cue", parts.join(","));
  else url.searchParams.delete("cue");
  window.history.replaceState(window.history.state, "", url);
}

/** Development only: hear a moment as it would play now. */
export function playMoment(moment: Moment, cue?: CueName): void {
  const h = hitFor(moment);
  playHit(cue ? { ...h, cue } : h);
}

export const SOUND_PACKS = PACKS;

/** Development only: switch the pack live (the lab's pack row). */
export function setSoundPack(pack: PackName): void {
  if (process.env.NODE_ENV === "production") return;
  soundPlayer()?.setPack(pack);
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (pack === SOUND.pack) url.searchParams.delete("sound");
  else url.searchParams.set("sound", pack);
  window.history.replaceState(window.history.state, "", url);
}

/* ------------------------------------------------------------ the seam */

/** The seam ticks in twelfths; each tick a little higher than the last. */
const SEAM = { steps: 12, rateFrom: 0.9, rateTo: 1.35, gapMs: 14 } as const;

let seamStep = 0;

/**
 * The pouch calls this with the tear progress while the hand is on the strip
 * or the timeline runs it. A frame that crosses two twelfths still ticks
 * twice, a moment apart.
 */
export function tearProgress(p: number): void {
  const step = Math.floor(p * SEAM.steps + 1e-6);
  if (step <= seamStep) {
    if (step < seamStep) seamStep = step; // the strip laid back down a little
    return;
  }
  const from = seamStep + 1;
  seamStep = step;
  const tick = (k: number) =>
    playHit(hitFor("tick"), {
      playbackRate: SEAM.rateFrom + ((SEAM.rateTo - SEAM.rateFrom) * k) / (SEAM.steps - 1),
      retrigger: "overlap",
      cooldownMs: 0,
    });
  // The last twelfth is the seal giving.
  for (let k = from; k <= Math.min(step, SEAM.steps - 1); k++) {
    if (k === from) tick(k);
    else setTimeout(() => tick(k), (k - from) * SEAM.gapMs);
  }
}

export function resetSeam(): void {
  seamStep = 0;
}

/* -------------------------------------------------------- the timelines */

/** A minimal view of a GSAP timeline, so this module needs no GSAP import. */
interface Scorable {
  call: (fn: () => void, params?: unknown[], position?: string | number) => unknown;
}

/** Five quick cues, one per card, the fan's own stagger; rising as they land, falling as they gather. */
function riffle(
  tl: Scorable,
  at: string | number,
  stagger: number,
  count: number,
  rising: boolean,
): void {
  const h = hitFor("fan");
  for (let i = 0; i < count; i++) {
    const pos = typeof at === "number" ? at + stagger * i : `${at}+=${(stagger * i).toFixed(3)}`;
    tl.call(
      () =>
        playHit(h, {
          playbackRate: riffleRate(i, count, rising),
          retrigger: "overlap",
          cooldownMs: 0,
        }),
      undefined,
      pos,
    );
  }
}

/** Something lands: the wood and the click over it, together. */
const landing = (wood: Hit, click: Hit) => () => {
  playHit(wood, { retrigger: "overlap" });
  playHit(click, { retrigger: "overlap" });
};

/**
 * The opening, from the choreographer's labels: the seal gives at `free`, the
 * stack rises at `rise`, the empty wrapper falls away under it from `drop`,
 * the stack lands as the fan takes it, and the cards riffle out from `fan`.
 */
export function scoreOpening(
  tl: Scorable,
  labels: { free: string; rise: string; drop: string; fan: string },
  fanStagger: number,
  count: number,
): void {
  tl.call(() => playHit(hitFor("seal")), undefined, labels.free);
  tl.call(() => playHit(hitFor("rise")), undefined, labels.rise);
  // The wrapper eases into its fall: it is seen to go a little after it starts.
  tl.call(() => playHit(MIX.fall, { retrigger: "overlap" }), undefined, `${labels.drop}+=0.22`);
  tl.call(landing(MIX.settle, MIX.settleClick), undefined, `${labels.fan}-=0.05`);
  riffle(tl, labels.fan, fanStagger, count, true);
}

/** Reduced motion: no ceremony, so the seal and the riffle land together. */
export function scoreOpeningBrief(tl: Scorable, count: number): void {
  tl.call(() => playHit(hitFor("seal")), undefined, 0);
  riffle(tl, 0.04, 0.035, count, true);
}

/** The put-away without its ceremony (reduced motion): the cards gather in a falling riffle, then the pack is whole again. */
export function scoreReplay(tl: Scorable, duration: number, count: number): void {
  riffle(tl, 0, Math.min(0.05, duration / (count + 2)), count, false);
  tl.call(landing(MIX.settle, MIX.wholeAgain), undefined, Math.max(0, duration - 0.06));
}

/**
 * The put-away, at the moments its plan gives (lib/pack/put-away.ts): the
 * opening's own cues, backward. The cards gather in a falling riffle, the
 * stack slides back in a shade lower than it rose and lands in the pack, the
 * seam closes in the tear's ticks, falling, and the pack is whole again.
 */
export function scorePutAway(
  tl: Scorable,
  marks: { slide: number; landed: number; seam: number[]; whole: number },
  count: number,
): void {
  riffle(tl, 0, 0.05, count, false);
  tl.call(() => playHit({ ...hitFor("rise"), rate: BACK_RATE }), undefined, marks.slide);
  tl.call(landing(MIX.settle, MIX.settleClick), undefined, marks.landed);
  const last = SEAM.steps - 1;
  marks.seam.forEach((at, k) => {
    const rate = SEAM.rateFrom + ((SEAM.rateTo - SEAM.rateFrom) * (last - k)) / last;
    tl.call(
      () => playHit(hitFor("tick"), { playbackRate: rate, retrigger: "overlap", cooldownMs: 0 }),
      undefined,
      at,
    );
  });
  tl.call(() => playHit(MIX.wholeAgain), undefined, marks.whole);
}

/** A card put back: it leaves at once, and lands when it is home (the flight is all but done there). */
export function scorePutBack(tl: Scorable, duration: number): void {
  tl.call(() => playHit(MIX.leave), undefined, 0);
  tl.call(landing(MIX.land, MIX.landClick), undefined, duration * 0.58);
}

/**
 * Development only: the lab's "In sequence", with the real timeline's gaps:
 * the opening, then the put-away at the moments its plan gives (`putAway`).
 */
export function previewOpening(putAway: Parameters<typeof scorePutAway>[1]): void {
  resetSeam();
  const run = 620;
  for (let i = 1; i < SEAM.steps; i++)
    setTimeout(() => tearProgress(i / SEAM.steps), (run * i) / SEAM.steps);
  const tl: Scorable = {
    call: (fn, _p, at) => setTimeout(fn, run + (Number(at ?? 0) * 1000) / TIMING.openingRate),
  };
  const drop = TIMING.riseDelay + TIMING.dropAfterRise;
  const tail = window.innerWidth < MOBILE_MAX_WIDTH ? TIMING.dropTail.phone : TIMING.dropTail.wide;
  const fan = drop + TIMING.withdraw - tail + TIMING.riffleAt;
  tl.call(() => playHit(hitFor("seal")), undefined, 0);
  tl.call(() => playHit(hitFor("rise")), undefined, TIMING.riseDelay);
  tl.call(() => playHit(MIX.fall, { retrigger: "overlap" }), undefined, drop + 0.22);
  tl.call(landing(MIX.settle, MIX.settleClick), undefined, fan - 0.05);
  riffle(tl, fan, TIMING.fanStagger, 5, true);
  setTimeout(() => {
    const fake: Scorable = { call: (fn, _p, at) => setTimeout(fn, Number(at ?? 0) * 1000) };
    scorePutAway(fake, putAway, 5);
  }, run + 3800);
}

export const currentSoundPack = (): PackName => devPack() ?? SOUND.pack;

/** Back and left sit a shade lower than on and right. */
const toward = (h: Hit, from: number, to: number): Hit =>
  to < from ? { ...h, rate: BACK_RATE } : h;

/**
 * The hit a transition earns, if any. Reading the state machine keeps every
 * sound in one place and out of the gesture code.
 */
export function hitForTransition(prev: PackState, next: PackState): Hit | null {
  if (prev === next) return null;
  // The tear, the opening and a put back are scored on the choreographer's timeline.
  if (next.phase === "tearing") return prev.phase === "sealed" ? hitFor("grip") : null;
  if (next.phase === "opening") return null;
  if (next.phase === "inspecting") {
    if (prev.phase === "hand") return MIX.pick;
    if (prev.phase === "unfolded") return MIX.collapse;
    if (prev.phase === "inspecting") {
      if (prev.side !== next.side) return MIX.turn;
      if (prev.index !== next.index) return toward(MIX.step, prev.index, next.index);
    }
    return null;
  }
  if (next.phase === "hand") {
    // A swipe or a pill moves the fan; keys and Tab focus stay silent.
    if (prev.phase === "hand" && prev.focus !== next.focus && next.via !== "keyboard")
      return toward(MIX.browse, prev.focus, next.focus);
    return null;
  }
  // Page to page (Write to me from /work) is the same cue, quieter: the paper
  // stays up and only its page changes.
  if (next.phase === "unfolded") return prev.phase === "unfolded" ? MIX.pageSwap : MIX.expand;
  if (next.phase === "sealed" && prev.phase === "tearing") return hitFor("release");
  // A put-away is scored on its timeline (the riffle back, then the seal).
  return null;
}
