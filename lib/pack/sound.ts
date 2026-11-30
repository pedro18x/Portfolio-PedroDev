/**
 * UI sounds: semantic cues from uisfx, synthesized locally with Web Audio (no
 * audio files), played on state transitions and a few HTML moments, never
 * from pointer handlers. Rules: nothing before the first trusted gesture
 * (browsers refuse it anyway, so the entrance stays silent), nothing on hover,
 * focus or the calendar, keys sound like gestures, moves that repeat while
 * browsing stay quiet. The pack and the master volume live here.
 */
import {
  createUISFX,
  type CueName,
  type PackName,
  type PlayOptions,
  type UISFXPlayer,
} from "uisfx";
import type { PackState } from "./state";

export const SOUND = {
  /** "zen": paper folds, soft brush, warm wood. Dev: `?sound=<pack>` auditions another. */
  pack: "zen" as PackName,
  /** Master volume; each cue carries its own gain on top. */
  volume: 0.35,
  enabledByDefault: true,
  /** localStorage key for the visitor's choice: "on" | "off". */
  storageKey: "pack-sound",
  /** Volume multiplier for cues that repeat while browsing the cards. */
  quiet: 0.55,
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
let armed = false;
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

/** Call from a trusted gesture (the first press or key). Safe to repeat. */
export function unlockSound(): void {
  const p = soundPlayer();
  if (!p || armed) return;
  p.unlock()
    .then((ok) => {
      armed = ok;
      if (ok) warmCues(p);
    })
    .catch(() => {});
}

/**
 * A cue is synthesised on the main thread the first time it plays: the
 * opening's cues (the seal giving, the stack rising, the fan) would each cost
 * a dropped frame at the moment they play. They are rendered ahead, one per
 * idle moment, once sound is unlocked.
 */
function warmCues(p: UISFXPlayer): void {
  const queue = Array.from(new Set((Object.keys(MOMENTS) as Moment[]).map((m) => momentCue(m))));
  const later = (fn: () => void) => {
    if (typeof window.requestIdleCallback === "function")
      window.requestIdleCallback(fn, { timeout: 500 });
    else setTimeout(fn, 50);
  };
  const next = () => {
    const cue = queue.shift();
    if (!cue) return;
    p.preload([cue])
      .catch(() => {})
      .finally(() => later(next));
  };
  later(next);
}

export function playSound(cue: CueName, options?: PlayOptions): void {
  const p = soundPlayer();
  if (!p || !p.isEnabled()) return;
  try {
    p.play(cue, options);
  } catch {
    /* a sound is never worth an error */
  }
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
    p.play("toggle-on");
    return;
  }
  const token = ++muting;
  const cue = p.play("toggle-off");
  const mute = () => {
    if (token === muting) p.setEnabled(false);
  };
  if (cue) cue.ended.then(mute, mute);
  else mute();
}

export interface Cue {
  name: CueName;
  options?: PlayOptions;
}

/**
 * The opening and the put-away are scored on their timelines, not on state
 * changes: one physical event, every sound answering something visible, all
 * in the cards' own vocabulary (movement, selection, input) so the sequence
 * reads as one language with the hand. Development only: `?cue=tick:typing,
 * seal:release` overrides a moment, `?soundlab=1` shows the lab. Production
 * plays the defaults.
 */
export type Moment = "grip" | "tick" | "seal" | "rise" | "fan" | "release";

export interface MomentSpec {
  label: string;
  /** When it plays. */
  when: string;
  cue: CueName;
  candidates: readonly CueName[];
  volume?: number;
}

export const MOMENTS: Record<Moment, MomentSpec> = {
  grip: {
    label: "Grip",
    when: "the hand pinches the strip's corner",
    cue: "drag-start",
    candidates: ["drag-start", "press", "long-press", "focus"],
    volume: SOUND.quiet,
  },
  tick: {
    label: "Seam",
    when: "every twelfth of the seam torn, following the hand, rising in pitch",
    cue: "typing",
    candidates: ["typing", "hover", "progress-step", "seek", "check"],
    volume: 0.4,
  },
  seal: {
    label: "Seal gives",
    when: "the last of the seam rips and the strip lets go",
    cue: "snap",
    candidates: ["snap", "release", "drop", "reorder", "open"],
  },
  rise: {
    label: "Stack rises",
    when: "the cards slide up through the mouth",
    cue: "swipe",
    candidates: ["swipe", "drag-start", "seek", "hover"],
    volume: SOUND.quiet,
  },
  fan: {
    label: "Fan",
    when: "each card lands in the hand, five in a riffle (the hand's own cue)",
    cue: "select",
    candidates: ["select", "reorder", "check", "hover", "typing"],
    volume: SOUND.quiet,
  },
  release: {
    label: "Tear abandoned",
    when: "the strip is let go before the seam commits and lies back down",
    cue: "release",
    candidates: ["release", "cancel", "undo", "drop", "deselect"],
    volume: SOUND.quiet,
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
  return momentOverrides[moment] ?? MOMENTS[moment].cue;
}

const cueFor = (moment: Moment): Cue => {
  const v = MOMENTS[moment].volume;
  return v === undefined
    ? { name: momentCue(moment) }
    : { name: momentCue(moment), options: { volume: v } };
};

/** Development only: the lab sets a moment's cue for this page and writes it to the URL. */
export function setMomentCue(moment: Moment, cue: CueName): void {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return;
  readUrlOverrides();
  momentOverrides[moment] = cue;
  const url = new URL(window.location.href);
  const parts = (Object.keys(MOMENTS) as Moment[])
    .filter((m) => momentOverrides[m] && momentOverrides[m] !== MOMENTS[m].cue)
    .map((m) => `${m}:${momentOverrides[m]}`);
  if (parts.length) url.searchParams.set("cue", parts.join(","));
  else url.searchParams.delete("cue");
  window.history.replaceState(window.history.state, "", url);
}

/** Development only: hear a moment as it would play now. */
export function playMoment(moment: Moment, cue?: CueName): void {
  const c = cueFor(moment);
  playSound(cue ?? c.name, c.options);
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
export const SEAM = { steps: 12, rateFrom: 0.9, rateTo: 1.35, retriggerMs: 30 } as const;

let seamStep = 0;

/** The pouch calls this with the tear progress while the hand is on the strip or the timeline runs it. */
export function tearProgress(p: number): void {
  const step = Math.floor(p * SEAM.steps + 1e-6);
  if (step <= seamStep) {
    if (step < seamStep) seamStep = step; // the strip laid back down a little
    return;
  }
  seamStep = step;
  if (step >= SEAM.steps) return; // the last twelfth is the seal giving
  const c = cueFor("tick");
  const rate = SEAM.rateFrom + ((SEAM.rateTo - SEAM.rateFrom) * step) / (SEAM.steps - 1);
  playSound(c.name, {
    ...c.options,
    playbackRate: rate,
    retrigger: "overlap",
    cooldownMs: SEAM.retriggerMs,
  });
}

export function resetSeam(): void {
  seamStep = 0;
}

/* -------------------------------------------------------- the timelines */

/** A minimal view of a GSAP timeline, so this module needs no GSAP import. */
interface Scorable {
  call: (fn: () => void, params?: unknown[], position?: string | number) => unknown;
}

/** Five quick cues, one per card, the fan's own stagger. */
function riffle(tl: Scorable, at: string | number, stagger: number, count: number): void {
  const c = cueFor("fan");
  for (let i = 0; i < count; i++) {
    const pos = typeof at === "number" ? at + stagger * i : `${at}+=${(stagger * i).toFixed(3)}`;
    tl.call(
      () => playSound(c.name, { ...c.options, retrigger: "overlap", cooldownMs: 0 }),
      undefined,
      pos,
    );
  }
}

/**
 * The opening, from the choreographer's labels: the seal gives at `free`,
 * the stack rises at `rise`, the cards land from `fan` with the fan's stagger.
 */
export function scoreOpening(
  tl: Scorable,
  labels: { free: string; rise: string; fan: string },
  fanStagger: number,
  count: number,
): void {
  const seal = cueFor("seal");
  const rise = cueFor("rise");
  tl.call(() => playSound(seal.name, seal.options), undefined, labels.free);
  tl.call(() => playSound(rise.name, rise.options), undefined, labels.rise);
  riffle(tl, labels.fan, fanStagger, count);
}

/** Reduced motion: no ceremony, so the seal and the riffle land together. */
export function scoreOpeningBrief(tl: Scorable, count: number): void {
  const seal = cueFor("seal");
  tl.call(() => playSound(seal.name, seal.options), undefined, 0);
  riffle(tl, 0.04, 0.035, count);
}

/** The put-away: the cards gather in a riffle, then the pack is whole again. */
export function scoreReplay(tl: Scorable, duration: number, count: number): void {
  riffle(tl, 0, Math.min(0.05, duration / (count + 2)), count);
  const seal = cueFor("seal");
  tl.call(
    () => playSound(seal.name, { ...seal.options, volume: SOUND.quiet }),
    undefined,
    Math.max(0, duration - 0.06),
  );
}

/** Development only: the lab's "In sequence", with the real timeline's gaps. */
export function previewOpening(): void {
  resetSeam();
  const run = 620;
  for (let i = 1; i < SEAM.steps; i++)
    setTimeout(() => tearProgress(i / SEAM.steps), (run * i) / SEAM.steps);
  const tl: Scorable = {
    call: (fn, _p, at) => setTimeout(fn, run + Number(at ?? 0) * 1000),
  };
  const seal = cueFor("seal");
  const rise = cueFor("rise");
  tl.call(() => playSound(seal.name, seal.options), undefined, 0);
  tl.call(() => playSound(rise.name, rise.options), undefined, 0.24);
  // The opening's `fan` label: rise 0.24 + drop 0.52 + stack 0.45 + 0.38 s into
  // the descent (the fan takes over 0.08 s before the stack lands).
  riffle(tl, 1.59, 0.05, 5);
  setTimeout(() => {
    const fake: Scorable = { call: (fn, _p, at) => setTimeout(fn, Number(at ?? 0) * 1000) };
    scoreReplay(fake, 0.5, 5);
  }, run + 3800);
}

export const currentSoundPack = (): PackName => devPack() ?? SOUND.pack;

/**
 * The cue a transition earns, if any. Reading the state machine keeps every
 * sound in one place and out of the gesture code.
 */
export function cueForTransition(prev: PackState, next: PackState): Cue | null {
  if (prev === next) return null;
  // The tear and the opening are scored on the choreographer's timeline.
  if (next.phase === "tearing") return prev.phase === "sealed" ? cueFor("grip") : null;
  if (next.phase === "opening") return null;
  if (next.phase === "inspecting") {
    if (prev.phase === "hand") return { name: "select" };
    if (prev.phase === "unfolded") return { name: "collapse" };
    if (prev.phase === "inspecting") {
      if (prev.side !== next.side) return { name: "swipe" };
      if (prev.index !== next.index) return { name: "select", options: { volume: SOUND.quiet } };
    }
    return null;
  }
  if (next.phase === "hand") {
    if (prev.phase === "inspecting") return { name: "drop" };
    // A swipe or a pill moves the fan with the quiet select; keys and Tab focus stay silent.
    if (prev.phase === "hand" && prev.focus !== next.focus && next.via !== "keyboard")
      return { name: "select", options: { volume: SOUND.quiet } };
    return null;
  }
  if (next.phase === "unfolded")
    // Page to page (Write to me from /work) is the same cue, quieter: the
    // paper stays up and only its page changes.
    return prev.phase === "unfolded"
      ? { name: "expand", options: { volume: SOUND.quiet } }
      : { name: "expand" };
  if (next.phase === "sealed") {
    if (prev.phase === "tearing") return cueFor("release");
    // A put-away is scored on its timeline (the riffle back, then the seal).
  }
  return null;
}
