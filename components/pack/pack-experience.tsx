"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { artSrc, cards, pack, rarityLabel, reverseText } from "@/lib/cards";
import {
  countLabel,
  dayOf,
  longDate,
  rangeLabel,
  rangeWeeks,
  type GithubSnapshot,
} from "@/lib/pack/github-card";
import type { CalendarCell } from "./scene";
import {
  closeAll,
  closeTiles,
  dealPairs,
  faceUp,
  PAIR_COLS,
  PAIR_KINDS,
  pairsDone,
  pairsLine,
  turnTile,
  type Pairs,
} from "@/lib/pack/pairs";
import { createRig } from "@/lib/pack/rig";
import { HOME_ROUTE, isDetailRoute, pageTitle, type DetailRoute } from "@/lib/pack/routes";
import {
  cardsHidden,
  indexForRoute,
  initialPackState,
  packReducer,
  type EventVia,
  type PackState,
} from "@/lib/pack/state";
import { useMorphedValue } from "@/components/use-morphing-text";
import { requestFirstImages } from "@/lib/pack/first-images";
import {
  CSS_EASE_STRONG,
  ENTRANCE,
  GESTURE,
  PREROLL_CSS,
  STILL_READY_JS,
  TIMING,
} from "@/lib/pack/tunables";
import type { EntranceBeat } from "@/lib/pack/entrance";
import { EntranceScrubber } from "@/components/pack/entrance-scrubber";
import { SoundLab } from "@/components/pack/sound-lab";
import {
  hitForTransition,
  playHit,
  playDeal,
  playWin,
  setSoundEnabled,
  SOUND,
  soundEnabled,
  unlockSound,
  warmAudio,
} from "@/lib/pack/sound";
import { BACK_RATE, MIX } from "@/lib/pack/sound-levels";
import { PEMark } from "./pe-mark";
import { SceneBoundary } from "./scene-boundary";

/**
 * Client boundary for the whole experience. Owns the discrete state machine
 * and the HTML layer: the status line, the controls outside the card, the
 * text-first list and the unfolded pages. The WebGL scene loads only in the
 * browser; everything a search engine or a no-WebGL visitor needs is real
 * HTML here.
 */
/** The pairs' pictures by name, in the deck's order (lib/pack/pairs.ts). */
const PAIR_NAMES = ["About", "Education", "Interests", "On GitHub", "Work", "the pack"];
/** How long two tiles that differ stay up, and how long every tile takes to close before a new deal. */
const PAIR_LOOK_MS = 900;
/** When a turning tile's picture can be read: its turn slows into the landing. */
const PAIR_LANDS_MS = 260;
const PAIR_LANDS_KEYED_MS = 150;
const PAIR_CLOSE_MS = 420;

type SceneComponent = typeof import("./scene").Scene;
let sceneModule: Promise<SceneComponent> | null = null;
/**
 * The WebGL scene's code, fetched once the browser is known to have WebGL2.
 * Loaded by hand rather than through next/dynamic: that goes through
 * React.lazy and Suspense, and React holds a Suspense reveal for up to 300 ms
 * after its fallback, which kept the pack's first frame waiting about 280 ms.
 */
const loadScene = (): Promise<SceneComponent> =>
  (sceneModule ??= import("./scene").then((m) => m.Scene));
/** The long-form pages (experience, contact form) stay out of the first load until a card unfolds. */
const loadUnfoldedPage = () => import("./unfolded-page").then((m) => m.UnfoldedPage);
/**
 * Memoized: on /work and /contact the server's HTML of the page stays on
 * screen until this code arrives, but only while nothing re-renders it. The
 * stage re-renders as it mounts (WebGL, media queries), and new handlers then
 * made React drop that HTML for the empty fallback until the code landed:
 * 23 s of a blank page over 3G. Its props are kept stable (see the stage).
 */
const UnfoldedPage = memo(dynamic(loadUnfoldedPage, { ssr: true }));

/** The poster's CSS animation by name (PREROLL_CSS), or null when it is not running. */
function posterAnimation(name: string): CSSAnimation | null {
  const run = document
    .getAnimations()
    .find((a): a is CSSAnimation => a instanceof CSSAnimation && a.animationName === name);
  return run ?? null;
}

/** three's WebGLRenderer needs WebGL2. */
function detectWebGL2(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Checked once, as this module first runs in the browser (before React
 * hydrates). With WebGL2 the scene's code and the sealed pack's first images
 * start downloading at once, side by side: on a phone over 4G, waiting for
 * hydration and then fetching one after the other kept the pack still for
 * seconds.
 */
const webgl2 = typeof window !== "undefined" && detectWebGL2();
/**
 * /work and /contact start as a page: the stage waits behind it until the
 * visitor goes back to the cards, so its 3 MB of code and images start only
 * once the page's own code is in (see the stage's mount). Fetched alongside,
 * they kept that code waiting 24 s over 3G.
 */
const startsOnPage = typeof window !== "undefined" && isDetailRoute(window.location.pathname);
if (webgl2 && !startsOnPage) {
  loadScene().catch(() => {});
  requestFirstImages();
}
// The audio output starts while the pack loads, so the first touch of the
// seal (the gesture that unlocks sound) does not pay for it mid-tear.
if (typeof window !== "undefined") warmAudio();

/** sessionStorage can throw with cookies blocked; treat that as "not opened". */
function readSessionOpened(): boolean {
  try {
    return sessionStorage.getItem("pack-opened") === "1";
  } catch {
    return false;
  }
}
function writeSessionOpened(): void {
  try {
    sessionStorage.setItem("pack-opened", "1");
  } catch {
    /* no storage: the next visit simply opens the pack again */
  }
}

/**
 * The list's marks on a history entry: View as a list adds an entry on the
 * same URL, so Back (a phone's back gesture too) closes the list instead of
 * leaving the site, and the scroll the list was left at when a link in it
 * opened another page.
 */
interface ListEntry {
  packList?: boolean;
  packListY?: number;
}
const listEntry = (): ListEntry => (window.history.state as ListEntry | null) ?? {};
/** The marks to keep when the entry's URL is rewritten (Next adds its own keys back). */
const keptListMarks = (): ListEntry | null => {
  const { packList, packListY } = listEntry();
  return packList ? { packList, packListY } : null;
};

/**
 * A control row's box without its own transform (the small rise of an entry
 * fade): the copy it leaves behind replays that fade, rise included.
 */
function rowBox(el: HTMLElement): DOMRect {
  const box = el.getBoundingClientRect();
  const shift = new DOMMatrixReadOnly(getComputedStyle(el).transform);
  return new DOMRect(box.left - shift.m41, box.top - shift.m42, box.width, box.height);
}

/**
 * Holds back an element's entry fades (its CSS animations and its subtree's)
 * by `delay` ms. Only a fade that has not started is held, and only for this
 * mount: the timing is set on the running animation, so a later mount, or a
 * row shown again after being hidden, starts from the CSS. A fade that would
 * end after `end` ms is shortened to end then, and by 0.2 s under reduced
 * motion. What it sets is noted in `held`, so a copy of the row is held the
 * same.
 */
function holdFade(
  el: Element,
  delay: number,
  reducedMotion: boolean,
  held: WeakMap<Element, OptionalEffectTiming>,
  end = Infinity,
) {
  const by = reducedMotion ? Math.min(end, 200) : end;
  for (const a of el.getAnimations({ subtree: true })) {
    if (!(a instanceof CSSAnimation) || !a.pending) continue;
    const effect = a.effect;
    if (!(effect instanceof KeyframeEffect) || !effect.target) continue;
    const t = effect.getTiming();
    const wait = Math.max(Number(t.delay) || 0, delay);
    const timing: OptionalEffectTiming =
      wait + (Number(t.duration) || 0) > by
        ? { delay: wait, duration: Math.max(0, by - wait) }
        : { delay: wait };
    effect.updateTiming(timing);
    held.set(effect.target, timing);
  }
}

/**
 * The sound toggle: a speaker, its waves drawn while sound is on and a
 * stroke across it while off; the two cross-fade (see .pack-sound in the CSS).
 */
/** The sound switch: the same on the stage, the pages and the list. */
function SoundToggle({
  on,
  onToggle,
}: {
  on: boolean;
  onToggle: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label="Sound"
      aria-pressed={on}
      // -mr: the 44 px target's icon lines up with the column's edge, like the mark.
      className="pack-sound pointer-events-auto press -mr-[13px] flex min-h-11 min-w-11 items-center justify-center text-[#6a6e69]"
      data-on={on ? "1" : "0"}
      onClick={onToggle}
    >
      <SoundIcon />
    </button>
  );
}

function SoundIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.75 7h2.5l3.5-3v10l-3.5-3h-2.5a.75.75 0 0 1-.75-.75v-2.5A.75.75 0 0 1 2.75 7Z" />
      <g className="pack-sound-waves">
        <path d="M11.5 6.5a3.5 3.5 0 0 1 0 5" />
        <path d="M13.5 4.5a6.4 6.4 0 0 1 0 9" />
      </g>
      <path className="pack-sound-off" d="M11.75 6.75l4 4.5m0-4.5-4 4.5" />
    </svg>
  );
}

const FALLBACK_INTRO = "This browser can't show the pack in 3D, so here are the cards as text.";

interface PackExperienceProps {
  /** Render already unfolded into this route (direct load of /work or /contact). */
  initialRoute?: DetailRoute;
  /** Server-fetched contribution snapshot for the On GitHub card; null when unavailable. */
  github?: GithubSnapshot | null;
}

export function PackExperience({ initialRoute, github = null }: PackExperienceProps) {
  const [state, dispatch] = useReducer(
    packReducer,
    initialRoute,
    (route): PackState =>
      route ? { phase: "unfolded", index: indexForRoute(route), route } : initialPackState,
  );
  const [webgl, setWebgl] = useState<"unknown" | "yes" | "no">("unknown");
  const [SceneView, setSceneView] = useState<SceneComponent | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [narrow, setNarrow] = useState(false);
  /** A touch screen, whatever its width (a phone held sideways gets the wide layout). */
  const [coarse, setCoarse] = useState(false);
  /** "View as a list": the same five cards as a paper page over the stage. */
  const [listOpen, setListOpen] = useState(false);
  /** After Back to the pack: the list stays drawn while it fades out over the stage. */
  const [listLeaving, setListLeaving] = useState(false);
  const listSection = useRef<HTMLElement>(null);
  /** How far the list was scrolled when it closed, and the page's width then: it fades out from there. */
  const listScroll = useRef({ y: 0, width: 0 });
  /** Noted on every scroll while the list is open: a Back puts the page's scroll back before the list can read it. */
  const listTracking = useRef(false);
  /** This page added the list's history entry, so leaving the list goes back through it. */
  const listPushed = useRef(false);
  /** That Back is on its way: a second Escape must not go back past the list. */
  const listBackPending = useRef(false);
  /** Where a list opened again from history scrolls to; null opens it at its start. */
  const listReturnY = useRef<number | null>(null);
  /** Set by Put the pack away: from then on the sealed row fades in as it returns. */
  const [packedAway, setPackedAway] = useState(false);
  /** When Put the pack away was pressed: a double click's second press lands on the list button. */
  const replayedAt = useRef(-Infinity);
  /** The last pointer press that swapped the bottom row: when and where it landed. */
  const swapPress = useRef({ t: -Infinity, x: 0, y: 0 });
  const rig = useRef(createRig(cards.length)).current;
  const cardButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const flipButton = useRef<HTMLButtonElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const listCards = useRef<(HTMLHeadingElement | null)[]>([]);
  const listTrigger = useRef<HTMLElement | null>(null);
  const readTextButton = useRef<HTMLButtonElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  /** Where a control row that just left fades out (see "Rows that leave fade out where they stood"). */
  const ghostLayer = useRef<HTMLDivElement>(null);
  /** Every row on screen at the last commit, and where it stood. */
  const shownRows = useRef<{ el: HTMLElement; rect: DOMRect }[]>([]);
  /** When each element of a row was first drawn: the clock of its entry fade. */
  const drawnAt = useRef(new WeakMap<Element, number>());
  /** The control a pointer just pressed, as it looked at the press. */
  const pressedLook = useRef<{ el: Element; style: Partial<CSSStyleDeclaration> } | null>(null);
  /** The focused control's keyboard ring, read while it is on screen. */
  const focusRing = useRef<{ el: Element; style: Partial<CSSStyleDeclaration> } | null>(null);
  /** The control a resting pointer hovers, as it looked when a key or click acted. */
  const hoverLook = useRef<{ el: Element; style: Partial<CSSStyleDeclaration> } | null>(null);
  /** Entry fades held back this mount (see holdFade), by element. */
  const heldFade = useRef(new WeakMap<Element, OptionalEffectTiming>());
  /** The fades of the copies that are leaving (see "Rows that leave fade out where they stood"). */
  const fadingCopies = useRef<Animation[]>([]);
  /** The hand card that owns hover, written straight to the DOM (no render per pointer move). */
  const onHover = useCallback((i: number | null) => {
    const el = stage.current;
    if (!el) return;
    if (i === null) delete el.dataset.hover;
    else el.dataset.hover = String(i);
  }, []);
  /** Once every card texture is drawn: written to the DOM, where probes and tests wait on it. */
  const cardsDrawn = useRef(false);
  const onTexturesReady = useCallback(() => {
    cardsDrawn.current = true;
    const el = stage.current;
    if (el) el.dataset.textures = "ready";
  }, []);
  const calendarGrid = useRef<HTMLDivElement>(null);
  /** The calendar day shown on the On GitHub card: hovered, tapped or focused. */
  const [calendar, setCalendar] = useState<CalendarCell | null>(null);
  /** Which half year the calendar prints: 0 the latest, 1 the one before. */
  const [calendarRange, setCalendarRange] = useState<0 | 1>(0);
  /** The print turning to the other half year: earlier a shade lower. */
  const rangeSound = (range: 0 | 1) =>
    playHit(range === 1 ? { ...MIX.range, rate: BACK_RATE } : MIX.range);
  const showRange = (range: 0 | 1) => {
    rangeSound(range);
    setCalendar(null);
    setCalendarRange(range);
  };
  /** Find the pairs, on the Interests reverse; dealt on the client, kept while the visit lasts. */
  const [pairs, setPairs] = useState<Pairs | null>(null);
  const pairsNow = useRef<Pairs | null>(null);
  const [tileFocus, setTileFocus] = useState<number | null>(null);
  const [tileKeyed, setTileKeyed] = useState(false);
  const pairsTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const shuffling = useRef(false);
  const [deals, setDeals] = useState(0);
  const showPairs = useCallback((next: Pairs) => {
    pairsNow.current = next;
    setPairs(next);
  }, []);
  useEffect(() => {
    showPairs(dealPairs());
    return () => clearTimeout(pairsTimer.current);
  }, [showPairs]);
  /** A tile turns with the cards' own cue; a pair that matches lands on the hand's. */
  const pressTile = useCallback(
    (tile: number, keyed: boolean) => {
      const was = pairsNow.current;
      if (!was || shuffling.current) return;
      const next = turnTile(was, tile);
      if (next === was) return;
      clearTimeout(pairsTimer.current);
      setTileKeyed(keyed);
      showPairs(next);
      playHit(MIX.tile);
      // What the turn found is heard once it can be seen: as the tile lands.
      const lands = reducedMotion ? 0 : keyed ? PAIR_LANDS_KEYED_MS : PAIR_LANDS_MS;
      if (next.won.some((w, i) => w && !was.won[i])) {
        setTimeout(() => playHit(MIX.match), lands);
        if (pairsDone(next)) setTimeout(() => playWin(PAIR_KINDS), lands + 240);
      }
      // Two that differ are left up long enough to be looked at.
      if (next.open.length === 2)
        pairsTimer.current = setTimeout(() => {
          if (!pairsNow.current) return;
          playHit(MIX.miss);
          showPairs(closeTiles(pairsNow.current));
        }, PAIR_LOOK_MS);
    },
    [showPairs, reducedMotion],
  );
  const onTile = useCallback((tile: number) => pressTile(tile, false), [pressTile]);
  /** Every tile goes face down, then the new deal lies where the old one did. */
  const shufflePairs = () => {
    if (!pairsNow.current || shuffling.current) return;
    clearTimeout(pairsTimer.current);
    shuffling.current = true;
    showPairs(closeAll(pairsNow.current));
    setDeals((n) => n + 1);
    playHit(MIX.leave);
    pairsTimer.current = setTimeout(
      () => {
        shuffling.current = false;
        showPairs(dealPairs());
        playDeal();
      },
      reducedMotion ? 0 : PAIR_CLOSE_MS,
    );
  };
  const game = useMemo(
    () => (pairs ? { pairs, focus: tileFocus, keyed: tileKeyed, deals } : null),
    [pairs, tileFocus, tileKeyed, deals],
  );
  const onCalendar = useCallback((cell: CalendarCell | null, source: "pointer" | "keyboard") => {
    setCalendar((cur) => {
      // A pointer leaving never dismisses a day chosen from the keyboard.
      if (!cell && cur && cur.source !== source) return cur;
      return cell;
    });
  }, []);

  /**
   * Whether the opening scene plays: decided here, before the scene mounts,
   * so its first frame is the shot's first frame (behind the still) and not
   * another pose. A plain first visit with motion allowed; never for a
   * direct card link, an opened session, a page that starts unfolded or
   * reduced motion. Development states that inspect the scene keep it.
   */
  const [arrivePlan, setArrivePlan] = useState(false);
  const arrivePlanRef = useRef(false);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const nq = matchMedia("(max-width: 599px)");
    const pq = matchMedia("(pointer: coarse)");
    const params = entryParams.current ?? new URLSearchParams();
    const devState = process.env.NODE_ENV !== "production" ? params.get("state") : null;
    const wanted = params.get("card");
    const wantedIndex = wanted ? cards.findIndex((c) => c.id === wanted) : -1;
    const devScene = devState === "hold" || devState?.startsWith("beat:") === true;
    const plan =
      !initialRoute &&
      (!devState || devScene) &&
      wantedIndex < 0 &&
      !readSessionOpened() &&
      !mq.matches;
    arrivePlanRef.current = plan;
    setArrivePlan(plan);
    if (webgl2) {
      setWebgl("yes");
      // A page route fetches its own code first (see startsOnPage).
      const pageFirst = initialRoute ? loadUnfoldedPage().catch(() => {}) : Promise.resolve();
      // From a page, Back before the cards are drawn opens the cards' page
      // (onPageReturn): fetched now, it opens at the press, where over 3G
      // fetching it then held the press unanswered for 8 s.
      if (initialRoute) pageFirst.then(() => router.prefetch(HOME_ROUTE));
      pageFirst.then(loadScene).then(
        (scene) => setSceneView(() => scene),
        () => dispatch({ type: "SCENE_FAILED" }),
      );
    } else {
      setWebgl("no");
      dispatch({ type: "SCENE_FAILED" });
    }
    // Back onto the list's entry from a page opened in the list loads this
    // page again: the list comes back where it was left.
    const entry = listEntry();
    if (webgl2 && !initialRoute && entry.packList) {
      listReturnY.current = entry.packListY ?? 0;
      listTracking.current = true;
      setListOpen(true);
    }
    const sync = () => {
      setReducedMotion(mq.matches);
      setNarrow(nq.matches);
      setCoarse(pq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    nq.addEventListener("change", sync);
    pq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      nq.removeEventListener("change", sync);
      pq.removeEventListener("change", sync);
    };
    // Once, at mount: the route the page started on never changes underneath it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production")
      (window as unknown as { __packRig?: unknown }).__packRig = rig;
  }, [rig]);

  // The entry URL is read once, before any effect can rewrite it.
  const entryParams = useRef<URLSearchParams | null>(null);
  if (entryParams.current === null && typeof window !== "undefined") {
    entryParams.current = new URLSearchParams(window.location.search);
  }

  /**
   * Development only: `?state=hold` keeps the scene at the shot's first frame
   * (for the still); `?state=beat:<name>[:<offset s>]` pauses the scene at a
   * beat; `?debug=entrance` adds the scrubber.
   */
  const [hold, setHold] = useState(false);
  const onSceneReady = useCallback(() => {
    const params = entryParams.current ?? new URLSearchParams();
    const devState = process.env.NODE_ENV !== "production" ? params.get("state") : null;
    if (devState === "hold") {
      // Exactly frame one: no push-in on the lens.
      rig.preroll = false;
      setHold(true);
      return;
    }
    if (devState?.startsWith("beat:")) {
      const [, name, offset] = devState.split(":");
      const at = ENTRANCE.beats[name as EntranceBeat] ?? 0;
      window.__packEntranceHold = at + Number(offset ?? 0);
      dispatch({ type: "SCENE_READY", arrive: true });
      return;
    }
    const wanted = params.get("card");
    const wantedIndex = wanted ? cards.findIndex((c) => c.id === wanted) : -1;
    const opened = readSessionOpened();
    // The opening scene plays once, on a plain first visit with motion
    // allowed (decided before the first frame, see arrivePlan). Direct card
    // links, an opened session, a page that starts unfolded and reduced
    // motion all go straight to their state with the pack settled.
    // Into the opening shot the cut waits until the still has finished
    // arriving (the focus pull, which itself waits for the image): the live
    // frame is the still's pixels sharp and opaque, never a soft or faded
    // one. Never longer than 6 s, should the image never come.
    const focus = arrivePlanRef.current ? posterAnimation("pack-focus") : null;
    if (focus && focus.playState !== "finished") {
      let sent = false;
      const send = () => {
        if (sent) return;
        sent = true;
        dispatch({ type: "SCENE_READY", arrive: arrivePlanRef.current });
      };
      focus.finished.then(send, send);
      setTimeout(send, 6000);
      return;
    }
    dispatch({ type: "SCENE_READY", arrive: arrivePlanRef.current });
    if (initialRoute) return;
    if (devState) {
      const [kind, n] = devState.split(":");
      const index = Number(n ?? 0);
      if (kind === "hand") dispatch({ type: "SHOW_HAND" });
      if (kind === "inspect") dispatch({ type: "PICK", index, side: "front" });
      if (kind === "back") dispatch({ type: "PICK", index, side: "back" });
      return;
    }
    if (wantedIndex >= 0) {
      dispatch({ type: "PICK", index: wantedIndex, side: "back" });
      return;
    }
    if (opened) dispatch({ type: "SHOW_HAND" });
  }, [initialRoute, rig]);
  /** The opening scene reached its invitation: the affordance may show while it settles. */
  const [invited, setInvited] = useState(false);
  const onBeat = useCallback((beat: EntranceBeat) => {
    if (beat === "invite") setInvited(true);
  }, []);
  useEffect(() => {
    if (state.phase !== "arriving") setInvited(false);
  }, [state.phase]);

  // Remember that the pack was opened, for the rest of this session only.
  useEffect(() => {
    if (state.phase === "hand" || state.phase === "inspecting") writeSessionOpened();
  }, [state.phase]);

  const pathname = usePathname();
  const router = useRouter();
  // Keep ?card=<id> in the URL while a card is open, so the link is shareable.
  // A page's URL is the State → URL effect's below; this one catches up once
  // the stage's own URL is back (after Write to me swapped /work for
  // /contact, the entry under it still names the Work card).
  useEffect(() => {
    if (typeof window === "undefined" || state.phase === "unfolded" || state.phase === "loading")
      return;
    if (isDetailRoute(window.location.pathname)) return;
    const url = new URL(window.location.href);
    const wanted = state.phase === "inspecting" ? cards[state.index].id : null;
    if (url.searchParams.get("card") === wanted) return;
    if (wanted) url.searchParams.set("card", wanted);
    else url.searchParams.delete("card");
    window.history.replaceState(keptListMarks(), "", url.pathname + url.search);
  }, [state, pathname]);
  const onSceneFailed = useCallback(() => dispatch({ type: "SCENE_FAILED" }), []);

  // Any change of card, side or phase dismisses the calendar day; a new card
  // starts on the latest half year.
  useEffect(() => {
    setCalendar(null);
  }, [state]);
  const inspectedIndex = state.phase === "inspecting" ? state.index : -1;
  useEffect(() => {
    setCalendarRange(0);
  }, [inspectedIndex]);

  /* ---------- URL ↔ state: pushState keeps Next's usePathname in sync ---------- */
  const pushed = useRef(false);
  const unfoldedRoute = state.phase === "unfolded" ? state.route : null;

  // State → URL.
  useEffect(() => {
    if (typeof window === "undefined") return;
    document.title = pageTitle(unfoldedRoute);
    if (unfoldedRoute) {
      if (window.location.pathname === unfoldedRoute) return;
      if (isDetailRoute(window.location.pathname)) {
        // A page swapped in from another page takes its place in history, so
        // Back and a refold both land on the card under it.
        window.history.replaceState(null, "", unfoldedRoute);
      } else {
        window.history.pushState(null, "", unfoldedRoute);
        pushed.current = true;
      }
    } else if (isDetailRoute(window.location.pathname)) {
      if (pushed.current) {
        pushed.current = false;
        window.history.back();
      } else {
        window.history.replaceState(null, "", HOME_ROUTE);
      }
    }
  }, [unfoldedRoute]);

  // URL → state (browser Back/Forward).
  useEffect(() => {
    if (isDetailRoute(pathname)) {
      if (!(state.phase === "unfolded" && state.route === pathname))
        dispatch({ type: "UNFOLD", route: pathname });
    } else if (state.phase === "unfolded") {
      pushed.current = false;
      dispatch({ type: "REFOLD" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  /* ---------- Page presence: fade in after the card fills the viewport ---------- */
  const [presence, setPresence] = useState<"entering" | "present" | "leaving" | "gone">(
    initialRoute ? "present" : "gone",
  );
  const shownCard = useRef(
    state.phase === "unfolded" || state.phase === "inspecting" ? cards[state.index] : cards[0],
  );
  const shownRoute = useRef<DetailRoute>(unfoldedRoute ?? "/work");
  const wasUnfolded = useRef(!!initialRoute);
  /** Still on the page the address opened, with no card unfolded yet. */
  const directPage = useRef(!!initialRoute);
  useLayoutEffect(() => {
    const page = stage.current?.querySelector<HTMLElement>(".pack-page");
    const bar = page?.querySelector<HTMLElement>(".pack-page-bar");
    if (wasUnfolded.current && state.phase !== "unfolded") {
      // Restore the stage before the first refold frame, even from a page's foot.
      const y = window.scrollY;
      window.scrollTo({ top: 0, behavior: "instant" });
      // Hold the leaving page where the visitor left it while it fades. At
      // scroll 0 its sticky bar sits at the page's top, so it shifts back down.
      if (page) page.style.transform = y ? `translateY(${-y}px)` : "";
      if (bar) bar.style.transform = y ? `translateY(${y}px)` : "";
    } else if (state.phase === "unfolded") {
      if (page) page.style.transform = "";
      if (bar) bar.style.transform = "";
    }
    wasUnfolded.current = state.phase === "unfolded";
  }, [state.phase]);
  useEffect(() => {
    if (state.phase === "unfolded") {
      shownCard.current = cards[state.index];
      shownRoute.current = state.route;
      setPresence((p) => (p === "present" ? p : "entering"));
      // The page fades in once the card fills the view: a key's flight is
      // capped (TIMING.keyboard), so its page comes in sooner too.
      const id = setTimeout(
        () => setPresence("present"),
        reducedMotion ? 60 : state.via === "keyboard" ? 120 : 360,
      );
      return () => clearTimeout(id);
    }
    directPage.current = false;
    setPresence((p) => (p === "gone" ? p : "leaving"));
    const id = setTimeout(() => setPresence("gone"), 220);
    return () => clearTimeout(id);
  }, [state, reducedMotion]);

  /* ---------- Presses that swap the bottom row ---------- */
  /** The pressed control as it looks under the pointer (pressed ink, hover), for the copy its row leaves. */
  const holdPressed = (e: React.MouseEvent<HTMLElement>) => {
    if (e.detail === 0) return;
    const s = getComputedStyle(e.currentTarget);
    pressedLook.current = {
      el: e.currentTarget,
      style: {
        opacity: s.opacity,
        transform: s.transform,
        color: s.color,
        backgroundColor: s.backgroundColor,
        textDecorationColor: s.textDecorationColor,
      },
    };
  };
  /** A pointer press that swaps the bottom row. Enter and Space (detail 0) are never stamped. */
  const stampSwap = (e: React.MouseEvent<HTMLElement>) => {
    if (e.detail === 0) return;
    swapPress.current = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    holdPressed(e);
  };
  /**
   * The second press of a double click or tap on a control that just swapped
   * the row: it lands on whatever took that spot. A key press always acts.
   */
  const onSwapSpot = (e: React.MouseEvent) =>
    e.detail > 0 &&
    e.timeStamp - swapPress.current.t < GESTURE.clickSuppressMs &&
    Math.abs(e.clientX - swapPress.current.x) < 24 &&
    Math.abs(e.clientY - swapPress.current.y) < 24;

  /* ---------- The list: a paper page over the stage ---------- */
  const openList = (event: React.MouseEvent<HTMLButtonElement>) => {
    // The second press of a double click on Put the pack away lands here.
    if (event.timeStamp - replayedAt.current < GESTURE.clickSuppressMs) return;
    if (onSwapSpot(event)) return;
    holdPressed(event);
    listTrigger.current = event.currentTarget;
    showList();
    // Its own history entry on the same URL: Back closes the list.
    if (!listEntry().packList) {
      window.history.pushState({ packList: true }, "");
      listPushed.current = true;
    }
  };
  const showList = () => {
    setCalendar(null);
    setListLeaving(false);
    setListOpen(true);
    listTracking.current = true;
    playHit(MIX.open);
  };
  /** `scrolled`: where the list stood, when the page's scroll has already been put back (a Back). */
  const closeList = (scrolled?: number) => {
    listTracking.current = false;
    listBackPending.current = false;
    listScroll.current = {
      y: scrolled ?? window.scrollY,
      width: document.documentElement.clientWidth,
    };
    setListOpen(false);
    setListLeaving(true);
    playHit(MIX.close);
  };
  /** Back to the pack and Escape: back through the list's entry when this page added it. */
  const leaveList = () => {
    if (listBackPending.current) return;
    if (listPushed.current && listEntry().packList) {
      listBackPending.current = true;
      window.history.back();
      return;
    }
    // An entry this page did not add (the list came back with the page):
    // going back through it would load the page again, so it is unmarked.
    if (listEntry().packList) window.history.replaceState({ ...listEntry(), packList: false }, "");
    closeList();
  };
  // The list's scroll, noted while it is open (see closeList).
  useEffect(() => {
    if (!listOpen) return;
    const note = () => {
      if (listTracking.current)
        listScroll.current = { y: window.scrollY, width: document.documentElement.clientWidth };
    };
    note();
    window.addEventListener("scroll", note, { passive: true });
    return () => window.removeEventListener("scroll", note);
  }, [listOpen]);
  // Back and Forward through the list's entry close and open it again.
  useEffect(() => {
    const onPop = () => {
      const onList = !!listEntry().packList;
      if (!onList && listOpen) {
        listPushed.current = false;
        closeList(listScroll.current.y);
      } else if (onList && !listOpen && webgl === "yes" && state.phase !== "unfolded") {
        listPushed.current = true;
        listReturnY.current = listScroll.current.y;
        showList();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // closeList and showList read only refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listOpen, webgl, state.phase]);
  // The list fades back out over the finished frame. Taken out of the flow,
  // it gives the stage back its own height and top in the same frame, so the
  // controls fade in at the foot of the screen under it, and it is held where
  // the visitor left it while it fades, as a leaving page is at a refold.
  useLayoutEffect(() => {
    if (!listLeaving) return;
    const list = listSection.current;
    const bar = list?.querySelector<HTMLElement>(".pack-list-bar");
    const { y, width } = listScroll.current;
    window.scrollTo({ top: 0, behavior: "instant" });
    // Out of the flow the list no longer gives the page a scrollbar. Where a
    // scrollbar takes room, the list keeps that room, so its column does not
    // shift sideways as the fade starts.
    const gutter = Math.max(0, document.documentElement.clientWidth - width);
    if (list) list.style.paddingRight = gutter ? `${gutter}px` : "";
    // At scroll 0 the sticky bar sits below the list's top padding; it moves
    // back to where it was stuck.
    const barShift = bar ? Math.max(0, y - bar.getBoundingClientRect().top) : 0;
    if (list) list.style.transform = y ? `translateY(${-y}px)` : "";
    if (bar) bar.style.transform = barShift ? `translateY(${barShift}px)` : "";
    const id = setTimeout(() => setListLeaving(false), 200);
    return () => {
      clearTimeout(id);
      if (list) {
        list.style.transform = "";
        list.style.paddingRight = "";
      }
      if (bar) bar.style.transform = "";
    };
  }, [listLeaving]);

  /* ---------- Sounds: on transitions, unlocked by the first gesture ---------- */
  const soundPrev = useRef(state);
  useEffect(() => {
    const prev = soundPrev.current;
    soundPrev.current = state;
    const hit = hitForTransition(prev, state);
    if (hit) playHit(hit);
  }, [state]);
  useEffect(() => {
    const arm = () => unlockSound();
    window.addEventListener("pointerdown", arm, { capture: true, passive: true });
    window.addEventListener("keydown", arm, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", arm, { capture: true });
      window.removeEventListener("keydown", arm, { capture: true });
    };
  }, []);
  const [sound, setSound] = useState<boolean>(SOUND.enabledByDefault);
  useEffect(() => {
    setSound(soundEnabled());
  }, []);
  // Stable, so the pages (memoized) can carry the same switch.
  const toggleSound = useCallback(() => {
    setSound((on) => {
      setSoundEnabled(!on);
      return !on;
    });
  }, []);
  // Sounds play on the pages and the list too (unfold, send, the list's
  // open and close), so the switch goes with them.
  const pageSound = useMemo(
    () => <SoundToggle on={sound} onToggle={toggleSound} />,
    [sound, toggleSound],
  );
  /** The list was open: focus goes back to the stage's controls once it closes. */
  const listFocusBack = useRef(false);
  /**
   * The list's focus and place are set once, as it opens. A list that came
   * back at load stays where it was left when the card in the URL is picked
   * up under it a moment later.
   */
  const listWasOpen = useRef(false);
  useEffect(() => {
    if (listOpen) {
      if (listWasOpen.current) return;
      listWasOpen.current = true;
      const heading = inspectedIndex >= 0 ? listCards.current[inspectedIndex] : listHeading.current;
      heading?.focus({ preventScroll: true });
      // Opened again from history, it stands where it was left.
      const y = listReturnY.current;
      listReturnY.current = null;
      if (y !== null) window.scrollTo({ top: y, behavior: "instant" });
      else if (inspectedIndex >= 0)
        heading?.scrollIntoView({ block: "start", behavior: "instant" });
      listFocusBack.current = true;
    } else {
      listWasOpen.current = false;
      if (!listFocusBack.current) return;
      // The status line remounts on return, so use its current button ref.
      const target =
        inspectedIndex >= 0 ? readTextButton.current : (openButton.current ?? listTrigger.current);
      target?.focus({ preventScroll: true });
      listFocusBack.current = false;
    }
  }, [listOpen, inspectedIndex]);
  useEffect(() => {
    if (state.phase === "unfolded") setListOpen(false);
  }, [state.phase]);

  /* ---------- Focus management ---------- */
  const lastPutBack = useRef<number | null>(null);
  useEffect(() => {
    if (state.phase === "hand" && lastPutBack.current !== null) {
      cardButtons.current[lastPutBack.current]?.focus({ preventScroll: true });
      lastPutBack.current = null;
    }
    // Refolding keeps the HUD hidden until the paper's exit completes.
    // Focusing a hidden control is ignored by the browser.
    if (state.phase === "inspecting" && presence === "gone") {
      const button = flipButton.current;
      // After a pointer pick the focus still moves (screen readers follow it),
      // but its ring waits for the first key: a click never draws one.
      if (button && lastInput.current === "pointer") button.dataset.quietFocus = "1";
      button?.focus({ preventScroll: true });
    }
  }, [state, presence]);

  // The last kind of input, so moved focus draws a ring only for keyboards.
  const lastInput = useRef<"pointer" | "keyboard">("pointer");

  // "Open the pack" shows at the invitation beat, half a second before the
  // opening shot lands, and the reducer opens only a sealed pack: a press in
  // that half second is kept and carried out once the pack is at rest.
  const openQueued = useRef(false);
  useEffect(() => {
    if (state.phase === "sealed" && openQueued.current) {
      openQueued.current = false;
      dispatch({ type: "OPEN" });
    } else if (state.phase !== "arriving" && state.phase !== "sealed") {
      openQueued.current = false;
    }
  }, [state.phase]);

  // The moves that take away the control that had focus hand it on, so a
  // keyboard or screen-reader visitor never lands on the page's body: the
  // hand's current card after the opening, Open the pack after a reseal,
  // the list's heading when a page whose scene failed folds back.
  // A press on the pack itself takes no control away, so Tab still starts at
  // card 01: only the Open the pack button's opening hands focus on.
  const openedByButton = useRef(false);
  const phaseBefore = useRef(state.phase);
  const [resealed, setResealed] = useState(false);
  useEffect(() => {
    const from = phaseBefore.current;
    phaseBefore.current = state.phase;
    if (from === state.phase) return;
    const take = (el: HTMLElement | null | undefined) => {
      if (!el) return;
      if (lastInput.current === "pointer") el.dataset.quietFocus = "1";
      el.focus({ preventScroll: true });
    };
    if (state.phase === "hand" && from === "opening") {
      if (openedByButton.current) take(cardButtons.current[state.focus]);
      openedByButton.current = false;
    }
    if (state.phase === "sealed" && (from === "hand" || from === "inspecting"))
      take(openButton.current);
    if (state.phase === "fallback" && from === "unfolded")
      listHeading.current?.focus({ preventScroll: true });
    setResealed(state.phase === "sealed" && (from === "hand" || from === "inspecting"));
    // Only a change of phase moves focus; the rest of the state is read as it is then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);
  useEffect(() => {
    // A key swaps a row as often as a pointer does: the ring on the focused
    // control is noted while it shows, so the copy its row leaves keeps it.
    const noteRing = () => {
      const el = document.activeElement;
      const s = el instanceof HTMLElement && el !== document.body ? getComputedStyle(el) : null;
      focusRing.current =
        el && s && s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0
          ? {
              el,
              style: {
                outline: s.outline,
                outlineOffset: s.outlineOffset,
                borderRadius: s.borderRadius,
                // A control shown only while focused (sr-only until then)
                // keeps its focused box: a copy never matches :focus-visible.
                position: s.position,
                width: s.width,
                height: s.height,
                margin: s.margin,
                padding: s.padding,
                overflow: s.overflow,
                clipPath: s.clipPath,
                whiteSpace: s.whiteSpace,
              },
            }
          : null;
    };
    // A key, or a click with no press under it (assistive tech), can swap a
    // row while the pointer rests on one of its controls: that control's
    // hover look is noted too. A copy is a clone and never matches :hover.
    const noteHover = () => {
      const deepest = [...(stage.current?.querySelectorAll("[data-row] :hover") ?? [])].pop();
      const el = deepest?.closest("button, a");
      const s = el ? getComputedStyle(el) : null;
      hoverLook.current =
        el && s
          ? {
              el,
              style: {
                color: s.color,
                backgroundColor: s.backgroundColor,
                textDecorationColor: s.textDecorationColor,
              },
            }
          : null;
    };
    const onPointer = (e: PointerEvent) => {
      lastInput.current = "pointer";
      // A press on the control that shows the ring leaves it on through the
      // click, so the copy its row leaves keeps it too.
      if (!(e.target instanceof Node && focusRing.current?.el.contains(e.target)))
        focusRing.current = null;
      hoverLook.current = null;
      // A press anywhere else ends the double press a row swap guards against.
      const swap = swapPress.current;
      if (Math.abs(e.clientX - swap.x) >= 24 || Math.abs(e.clientY - swap.y) >= 24)
        swap.t = -Infinity;
    };
    const onKey = (e: KeyboardEvent) => {
      // A shortcut held with Control, Alt or Meta is not keyboard use: the
      // browser draws no ring for it either.
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      // A control focused by a click shows its ring from this key on, so the
      // ring was never on screen: a row this key swaps leaves without it.
      const ringShown =
        lastInput.current === "keyboard" || focusRing.current?.el === document.activeElement;
      lastInput.current = "keyboard";
      document.querySelectorAll<HTMLElement>("[data-quiet-focus]").forEach((el) => {
        delete el.dataset.quietFocus;
      });
      if (ringShown) noteRing();
      else focusRing.current = null;
      noteHover();
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("focusin", noteRing, true);
    window.addEventListener("click", noteHover, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("focusin", noteRing, true);
      window.removeEventListener("click", noteHover, true);
    };
  }, []);
  /** A button pressed with Enter or Space starts its move at the keyboard's pace. */
  const keyed = useCallback(
    (): EventVia | undefined => (lastInput.current === "keyboard" ? "keyboard" : undefined),
    [],
  );
  // The page's handlers keep their identity across renders (see UnfoldedPage).
  const onPageReturn = useCallback(() => {
    // A page that opened the visit, left before the cards are drawn (over 3G,
    // half a minute): a refold would fly an invisible card onto an empty stage
    // and hold its controls there until they are. The cards' page instead,
    // where the pack has its own wait (the still, then slowLoad).
    if (!cardsDrawn.current) {
      router.push(HOME_ROUTE);
      return;
    }
    dispatch({ type: "REFOLD", via: keyed() });
  }, [keyed, router]);
  const onPageSwap = useCallback((route: DetailRoute) => dispatch({ type: "UNFOLD", route }), []);

  // On a phone the swipe hint has done its job once the visitor has swiped.
  const [browsed, setBrowsed] = useState(false);
  const firstFocus = useRef<number | null>(null);
  useEffect(() => {
    if (state.phase !== "hand") return;
    if (firstFocus.current === null) firstFocus.current = state.focus;
    else if (state.focus !== firstFocus.current) setBrowsed(true);
  }, [state]);
  // The same for the hand's and the open card's hints, which would otherwise
  // repeat a control on every visit: Pick a card up gives way after the
  // visit's first pick, the turn hint after the first turn by any route
  // (drag, pill, Space). Worked out in the render the move lands in, so a
  // hint that has done its job never shows for a frame first; one on screen
  // fades out like any cleared line.
  const [learnt, setLearnt] = useState({ from: state, picked: false, turned: false });
  let { picked, turned } = learnt;
  if (learnt.from !== state) {
    const prev = learnt.from;
    picked ||= prev.phase === "hand" && state.phase === "inspecting";
    turned ||=
      prev.phase === "inspecting" &&
      state.phase === "inspecting" &&
      prev.index === state.index &&
      prev.side !== state.side;
    setLearnt({ from: state, picked, turned });
  }

  const putBack = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) {
      if (onSwapSpot(e)) return;
      stampSwap(e);
    }
    if (state.phase === "inspecting") lastPutBack.current = state.index;
    dispatch({ type: "PUT_BACK", via: keyed() });
  };

  // Keys work wherever focus is (after a browser Back it often sits on <body>),
  // but never while typing in a field.
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      )
        return;
      // Shortcuts belong to the browser: Cmd+Left and Alt+Left go back.
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      // The text collection owns its keys while it covers the cards.
      if (listOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          leaveList();
        }
        return;
      }
      // A deliberate key during the opening scene finishes it; it never opens the pack.
      if (state.phase === "arriving" && e.key !== "Tab" && e.key !== "Shift") {
        dispatch({ type: "ARRIVED" });
        return;
      }
      if (e.key === "Escape") {
        if (calendar) {
          e.preventDefault();
          setCalendar(null);
          flipButton.current?.focus({ preventScroll: true });
        } else if (state.phase === "inspecting") {
          e.preventDefault();
          lastPutBack.current = state.index;
          dispatch({ type: "PUT_BACK", via: "keyboard" });
        } else if (state.phase === "unfolded") {
          // A message being sent finishes first: folding the page would abort
          // it (contact-form.tsx marks the form data-busy while it sends).
          if (document.querySelector("form[data-busy]")) return;
          e.preventDefault();
          // The page's own return (onPageReturn): before the cards are drawn,
          // the cards' page, never a refold onto an empty stage.
          if (!cardsDrawn.current) router.push(HOME_ROUTE);
          else dispatch({ type: "REFOLD", via: "keyboard" });
        }
      } else if (
        (e.key === "ArrowRight" || e.key === "ArrowLeft") &&
        (state.phase === "hand" || state.phase === "inspecting")
      ) {
        e.preventDefault();
        const delta = e.key === "ArrowRight" ? 1 : -1;
        dispatch({ type: "STEP", delta, via: "keyboard" });
        if (state.phase === "hand") {
          const next = Math.max(0, Math.min(cards.length - 1, state.focus + delta));
          cardButtons.current[next]?.focus({ preventScroll: true });
        }
      } else if (e.key === " " && state.phase === "inspecting" && target?.tagName !== "BUTTON") {
        // Space turns the card, unless a button has focus (it presses that).
        e.preventDefault();
        dispatch({ type: "FLIP", via: "keyboard" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, listOpen, calendar, router]);

  /* ---------- The calendar grid for the keyboard: one tab stop, arrows move ---------- */
  const calendarShown =
    state.phase === "inspecting" &&
    state.side === "back" &&
    cards[state.index].id === "github" &&
    !!github;
  const gameShown =
    state.phase === "inspecting" &&
    state.side === "back" &&
    cards[state.index].id === "interests" &&
    !!pairs;
  const tileGrid = useRef<HTMLDivElement>(null);
  const onTileKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.altKey || e.metaKey || tileFocus === null) return;
    const col = tileFocus % PAIR_COLS;
    const step: Record<string, number> = {
      ArrowRight: col < PAIR_COLS - 1 ? 1 : 0,
      ArrowLeft: col > 0 ? -1 : 0,
      ArrowDown: PAIR_COLS,
      ArrowUp: -PAIR_COLS,
    };
    if (!(e.key in step)) return;
    e.preventDefault();
    e.stopPropagation();
    const next = tileFocus + step[e.key];
    tileGrid.current
      ?.querySelector<HTMLButtonElement>(`[data-tile="${next}"]`)
      ?.focus({ preventScroll: true });
  };
  const span = github ? rangeWeeks(github, calendarRange) : { offset: 0, count: 0 };
  const cols = span.count;
  // The grid's day names (7 × 26) change only with the snapshot and the half
  // year, never with the day under the pointer, which renders once per day
  // crossed.
  const dayLabels = useMemo(() => {
    if (!calendarShown || !github) return null;
    const { offset, count } = rangeWeeks(github, calendarRange);
    return Array.from({ length: 7 }, (_, day) =>
      Array.from({ length: count }, (_, w) => {
        const abs = offset + w;
        const n = countLabel(github.counts[abs]?.[day] ?? null, github.weeks[abs]?.[day] ?? 0);
        return `${longDate(dayOf(github, abs, day))}, ${n}`;
      }),
    );
  }, [calendarShown, github, calendarRange]);
  const canGoEarlier = !!github && github.weeks.length > cols && calendarRange === 0;
  const activeCell = calendar ?? {
    week: Math.max(0, cols - 1),
    day: 6,
    source: "keyboard" as const,
  };
  const focusCell = (week: number, day: number) => {
    const el = calendarGrid.current?.querySelector<HTMLButtonElement>(
      `[data-week="${week}"][data-day="${day}"]`,
    );
    el?.focus({ preventScroll: true });
  };
  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const { week, day } = activeCell;
    let next: { week: number; day: number } | null = null;
    if (e.key === "ArrowRight") next = { week: Math.min(cols - 1, week + 1), day };
    else if (e.key === "ArrowLeft") next = { week: Math.max(0, week - 1), day };
    else if (e.key === "ArrowDown") next = { week, day: Math.min(6, day + 1) };
    else if (e.key === "ArrowUp") next = { week, day: Math.max(0, day - 1) };
    else if (e.key === "Home") next = { week: 0, day };
    else if (e.key === "End") next = { week: cols - 1, day };
    else if (e.key === "PageUp" && canGoEarlier) {
      e.preventDefault();
      rangeSound(1);
      setCalendarRange(1);
      setCalendar({ week, day, source: "keyboard" });
      return;
    } else if (e.key === "PageDown" && calendarRange === 1) {
      e.preventDefault();
      rangeSound(0);
      setCalendarRange(0);
      setCalendar({ week, day, source: "keyboard" });
      return;
    }
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    setCalendar({ ...next, source: "keyboard" });
    focusCell(next.week, next.day);
  };
  const calendarDay =
    calendar && github ? dayOf(github, span.offset + calendar.week, calendar.day) : null;
  const calendarCount =
    calendar && github
      ? countLabel(
          github.counts[span.offset + calendar.week]?.[calendar.day] ?? null,
          github.weeks[span.offset + calendar.week]?.[calendar.day] ?? 0,
        )
      : "";

  const current =
    state.phase === "inspecting" || state.phase === "unfolded" ? cards[state.index] : null;
  const action =
    state.phase === "inspecting" && state.side === "back" ? current?.primaryAction : null;
  const rowActions =
    state.phase === "inspecting" && state.side === "back"
      ? (current?.reverseRows?.filter((row) => row.href) ?? [])
      : [];
  // The invitation: functional, quiet, once the composition is ready.
  const invitedNow =
    state.phase === "sealed" ||
    state.phase === "tearing" ||
    (state.phase === "arriving" && invited);
  /** Open the pack and View as a list, kept in place through the opening. */
  const sealedRow = cardsHidden(state);
  // Open the pack arrives beside View as a list, which glides over to make
  // room instead of jumping there (a transform, on the compositor). Measured
  // by offsetLeft, which leaves the glide out: a commit mid-glide (the scene
  // settling) reads no move and leaves it running. Nothing is measured while
  // the controls are hidden under the list (no offsetParent).
  const sealedListButton = useRef<HTMLButtonElement>(null);
  const sealedListX = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = sealedListButton.current;
    const x = el?.offsetParent ? el.offsetLeft : null;
    const from = sealedListX.current;
    sealedListX.current = x;
    if (el && x !== null && from !== null && Math.abs(from - x) > 1) {
      // Under reduced motion it does not travel: it fades in at its new place.
      el.animate(
        reducedMotion
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ transform: `translateX(${from - x}px)` }, { transform: "none" }],
        { duration: reducedMotion ? 200 : 240, easing: CSS_EASE_STRONG },
      );
      // Open the pack fades in where the link starts its glide: it waits
      // until the link has cleared its box (60% of the glide at 40 ms).
      const open = openButton.current;
      if (open) holdFade(open, 40, reducedMotion, heldFade.current);
    }
  }, [invitedNow, state.phase, reducedMotion]);
  // A resize moves it without a commit: its place is read again, so the next
  // phase does not glide it by the resize.
  useEffect(() => {
    const measure = () => {
      const el = sealedListButton.current;
      sealedListX.current = el?.offsetParent ? el.offsetLeft : null;
    };
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  // The wording follows the pointer (a touch screen held sideways gets the
  // wide layout but still taps); the hand's hint follows the layout, since
  // only the phone's carousel swipes.
  const hint = invitedNow
    ? coarse
      ? "Drag the seal or tap the pack to open."
      : "Drag the seal to open."
    : state.phase === "hand"
      ? narrow
        ? browsed
          ? ""
          : "Swipe to browse."
        : picked
          ? ""
          : "Pick a card up."
      : state.phase === "inspecting" && state.side === "front" && !turned
        ? coarse
          ? "Tap to turn it over."
          : "Drag to turn it over."
        : "";
  // The hint changes in place through the blur crossfade, never a hard swap.
  const hintM = useMorphedValue(hint);
  const showScene = webgl === "yes" && state.phase !== "fallback";
  const listShown = state.phase === "fallback" || listOpen;
  const ListHeading = listShown || (webgl === "unknown" && !initialRoute) ? "h1" : "h2";
  const listDrawn = listShown || listLeaving;
  const hudHidden =
    state.phase === "fallback" || state.phase === "unfolded" || presence === "leaving" || listOpen;
  // On a phone the arrow pills stand in the same place in the hand and on an
  // open card, so between those two they carry over; anywhere else they fade
  // in with their row. Decided as a phase begins and reset while the controls
  // are hidden, never on a pill already shown: a fade added there would blink it.
  const [rowEntry, setRowEntry] = useState({ phase: state.phase, carry: false });
  if (rowEntry.phase !== state.phase) {
    const swap =
      (rowEntry.phase === "hand" && state.phase === "inspecting") ||
      (rowEntry.phase === "inspecting" && state.phase === "hand");
    setRowEntry({ phase: state.phase, carry: narrow && swap && !hudHidden });
  } else if (rowEntry.carry && hudHidden) {
    setRowEntry({ phase: state.phase, carry: false });
  }
  const arrowFade = rowEntry.carry ? "" : " pack-fade-in-place";

  /* ---------- Rows that leave fade out where they stood ---------- */
  // React drops a control row (or the hint, or the status line) in the same
  // commit that brings its replacement, and hides them all at once for the
  // list or a page. After every commit this notes where each one stands; one
  // that is gone at the next commit is cloned into the ghost layer at its
  // last place, inert and out of the accessibility tree, and fades out there
  // while the next row fades in. The copy carries on any entry fade the row
  // was still in, and keeps the look of the control that was just pressed
  // (or hovered, or focused from the keyboard).
  useLayoutEffect(() => {
    const host = stage.current;
    const layer = ghostLayer.current;
    if (!host || !layer) return;
    const now = performance.now();
    const pressed = pressedLook.current;
    pressedLook.current = null;
    const hovered = hoverLook.current;
    hoverLook.current = null;
    const ring = focusRing.current;
    const rows = [...host.querySelectorAll<HTMLElement>("[data-row]")].filter(
      (el) => !el.closest("[hidden]"),
    );
    const was = new Set(shownRows.current.map((r) => r.el));
    const left = shownRows.current.filter((r) => !rows.includes(r.el));
    // On a phone the arrows carry over: the next row's own stand in their place.
    const carried = rowEntry.carry && rows.some((el) => el.querySelector("[data-carry]"));
    // Rows that come up while a copy has just begun to leave wait until its
    // fade is this far along (the copy is down to about 12% by then, blurred,
    // or 7% under reduced motion): late enough that two rows never print over
    // each other, early enough that the row is never empty. Read off the fade
    // itself, so two commits before one paint hold alike.
    const holdMs = 40;
    const age = (fade: Animation) => Number(fade.currentTime ?? Infinity);
    const fading = fadingCopies.current.filter((fade) => age(fade) < holdMs);
    let statusCopy: HTMLElement | null = null;
    for (const r of left) {
      // The calendar's range leaves inside its card's controls.
      if (left.some((o) => o !== r && o.el.contains(r.el))) continue;
      // The hint fades itself out before it goes; it is cut only when the
      // controls are hidden at once.
      if (r.el.dataset.row === "hint" && !hudHidden) continue;
      const copy = r.el.cloneNode(true) as HTMLElement;
      const from = [r.el, ...r.el.querySelectorAll("*")];
      const to = [copy, ...copy.querySelectorAll<HTMLElement>("*")];
      const twin = new Map<Element, Element>();
      to.forEach((el, i) => {
        twin.set(el, from[i]);
        el.removeAttribute("id");
        el.removeAttribute("data-row");
        el.style.transition = "none";
        el.style.pointerEvents = "none";
        // A carried arrow is not drawn twice: a dimmed (disabled) one would darken.
        if (carried && el.hasAttribute("data-carry")) el.style.visibility = "hidden";
        // A control the pointer rests on fades out hovered; a pressed look wins.
        if (hovered && from[i] === hovered.el) Object.assign(el.style, hovered.style);
        if (pressed && from[i] === pressed.el) Object.assign(el.style, pressed.style);
        // A control focused from the keyboard fades out with its ring on.
        if (ring && from[i] === ring.el) Object.assign(el.style, ring.style);
      });
      copy.style.margin = "0";
      const ghost = document.createElement("div");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      Object.assign(ghost.style, {
        position: "fixed",
        left: `${r.rect.left}px`,
        top: `${r.rect.top}px`,
        width: `${r.rect.width}px`,
        height: `${r.rect.height}px`,
      });
      ghost.append(copy);
      layer.append(ghost);
      // Visibility, not opacity, says whether it was on screen: a row's opacity
      // is mid-fade at the commit it mounts, and the sealed row stays laid out,
      // invisible, through the opening.
      if (getComputedStyle(copy).visibility === "hidden") {
        ghost.remove();
        continue;
      }
      if (r.el.dataset.row === "status") statusCopy = ghost;
      // The copy's entry fades would start over on insertion: they pick up
      // where the row's own were instead (finished ones change nothing).
      for (const a of ghost.getAnimations({ subtree: true })) {
        const target = (a.effect as KeyframeEffect | null)?.target;
        const own = target ? twin.get(target) : undefined;
        if (!own) continue;
        // The pressed look already holds whatever that control's fade was at.
        if (own === pressed?.el) {
          a.cancel();
          continue;
        }
        // A fade that was held back is held the same in the copy.
        const held = heldFade.current.get(own);
        if (held) a.effect?.updateTiming(held);
        a.currentTime = now - (drawnAt.current.get(own) ?? now);
      }
      const fade = ghost.animate(
        [
          { opacity: 1, filter: "blur(0px)" },
          { opacity: 0, filter: reducedMotion ? "blur(0px)" : "blur(2px)" },
        ],
        {
          duration: reducedMotion ? 100 : 120,
          easing: CSS_EASE_STRONG,
          fill: "forwards",
        },
      );
      fade.finished.then(
        () => ghost.remove(),
        () => ghost.remove(),
      );
      fading.push(fade);
    }
    // A row that comes up where a copy is leaving waits until the copy is
    // nearly gone, so two sets of labels never draw over each other. Every row
    // that comes up then waits alike, so a row and the hint above it (a commit
    // later, the same paint) still fade in together, by 0.2 s under reduced
    // motion. A key's rows land with its move, by 0.22 s, whether or not a
    // copy is leaving (the calendar's range keeps its wait for the hint and
    // fades over the rest). A row back from hidden left no copy; a carried
    // arrow has no fade.
    const youngest = Math.min(...fading.map(age));
    const rowsBy = lastInput.current === "keyboard" ? TIMING.keyboard * 1000 : Infinity;
    if (youngest < holdMs || rowsBy < Infinity)
      for (const el of rows)
        if (!was.has(el))
          holdFade(el, Math.max(0, holdMs - youngest), reducedMotion, heldFade.current, rowsBy);
    // On a phone or a small tablet the list's bar prints the name over the
    // status line's. Opening, the list waits while the status line's copy
    // leaves under it; closing, the status line waits until the bar has all
    // but faded out over it (about 3% left at 90 ms), and still lands by 0.3 s
    // (0.2 s under reduced motion). Where the two names stand apart, neither
    // waits.
    const list = listSection.current;
    const overBar = (row: Element | null) => {
      const a = row?.querySelector("[data-identity]")?.getBoundingClientRect();
      const b = list?.querySelector("[data-identity]")?.getBoundingClientRect();
      return (
        !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      );
    };
    if (listShown && list && overBar(statusCopy))
      holdFade(list, holdMs, reducedMotion, heldFade.current);
    const status = rows.find((el) => el.dataset.row === "status");
    if (listLeaving && status && !was.has(status) && overBar(status))
      holdFade(status, 90, reducedMotion, heldFade.current, 300);
    // A hidden HUD starts its rows' entry fades over, from the CSS, when it
    // shows again: nothing it left behind holds them.
    if (hudHidden) {
      drawnAt.current = new WeakMap();
      heldFade.current = new WeakMap();
    }
    fadingCopies.current = hudHidden ? [] : fading;
    for (const row of rows)
      for (const el of [row, ...row.querySelectorAll("*")])
        if (!drawnAt.current.has(el)) drawnAt.current.set(el, now);
    shownRows.current = rows.map((el) => ({ el, rect: rowBox(el) }));
  });
  // A resize moves the rows without a commit.
  useEffect(() => {
    const measure = () => {
      for (const r of shownRows.current) r.rect = rowBox(r.el);
    };
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // The live scene is shown only once it has rendered its first correct frame
  // (the poster stands in until then); the two cross-fade on the same pose.
  // The list covers it without hiding it, so leaving the list lands on a
  // finished frame.
  const sceneHidden = presence === "present" || (state.phase === "loading" && !hold);
  const showPoster = !initialRoute && webgl !== "no" && state.phase === "loading" && !hold;
  /**
   * A slow load. The still is the opening shot's first frame, and its
   * push-in rests at ENTRANCE.preroll's end (8 s). Over 3G the scene came 40
   * to 55 s later, and the visitor watched a frozen frame (then a sliver of
   * the pack edge-on).
   * So once the push-in has run out with no scene, the pack turns to the
   * visitor: the still cross-fades to the settled pack, which floats and
   * turns slowly (the sealed sway, in CSS) until the live pack takes over,
   * settled, without the opening shot (as on a return visit). Decided here,
   * before the scene can arrive, so the poster and the plan always agree.
   */
  const [slowLoad, setSlowLoad] = useState(false);
  const poster = useRef<HTMLDivElement>(null);
  const restStill = useRef<HTMLImageElement>(null);
  const phaseNow = useRef(state.phase);
  phaseNow.current = state.phase;
  useEffect(() => {
    if (!arrivePlan || state.phase !== "loading") return;
    if (process.env.NODE_ENV !== "production" && entryParams.current?.get("state")) return;
    const run = posterAnimation("pack-preroll");
    if (!run) return;
    let img: HTMLImageElement | null = null;
    let cancelled = false;
    const turn = () => {
      if (cancelled || phaseNow.current !== "loading") return;
      arrivePlanRef.current = false;
      setArrivePlan(false);
      setSlowLoad(true);
    };
    // Not onto a still that has not loaded yet (a blank stage), and decoded
    // first: decoding it as it showed held a slow phone's frames for 130 ms.
    const decoded = () => {
      img?.decode().then(turn, turn);
    };
    const whenRestShows = () => {
      if (cancelled) return;
      img = restStill.current;
      if (!img) turn();
      else if (img.complete && img.naturalWidth > 0) decoded();
      else img.addEventListener("load", decoded, { once: true });
    };
    // When the push-in has run out on its own clock, which starts with the
    // image (STILL_READY_JS), not at the first paint.
    run.finished.then(whenRestShows, () => {});
    return () => {
      cancelled = true;
      img?.removeEventListener("load", decoded);
    };
  }, [arrivePlan, state.phase]);
  // The arrival waits for the still's image (STILL_READY_JS). Where the
  // inline script did not run (a render on the client), release it here.
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.packStill) return;
    const img = poster.current?.querySelector<HTMLImageElement>(".pack-poster-motion img");
    const go = () => {
      root.dataset.packStill = "1";
    };
    if (!img) return go();
    const ok = () => {
      img.decode().then(go, go);
    };
    if (img.complete) ok();
    else {
      img.addEventListener("load", ok, { once: true });
      img.addEventListener("error", go, { once: true });
    }
  }, []);
  // At the hand-over the floating still eases back to the settled pose over
  // the cross-fade, so the live pack (which starts there) lands on it.
  useEffect(() => {
    if (!slowLoad || showPoster) return;
    poster.current
      ?.querySelectorAll<HTMLElement>(".pack-poster-rest, .pack-poster-turn")
      .forEach((el) => {
        const from = getComputedStyle(el).transform;
        el.style.animation = "none";
        el.animate([{ transform: from }, { transform: "none" }], {
          duration: 300, // the cross-fade's own length (see the CSS)
          easing: CSS_EASE_STRONG,
          fill: "forwards",
        });
      });
  }, [slowLoad, showPoster]);
  // The poster never shows again once it has gone (nothing returns to
  // "loading"): 300 ms after it hides, when even the reduced-motion hand-over
  // is over, its stills are dropped, and with them the push-in's layer and
  // the decoded images. The element itself stays, hidden, as it was. Not
  // while the opening shot's lens still runs on the push-in's clock
  // (`rig.preroll`, see entranceZoom): removing the still would stop that
  // clock and cut the zoom in one frame. Checked again every 300 ms.
  const [posterGone, setPosterGone] = useState(false);
  useEffect(() => {
    if (showPoster || posterGone) return;
    const id = setInterval(() => {
      if (!rig.preroll) setPosterGone(true);
    }, 300);
    return () => clearInterval(id);
  }, [showPoster, posterGone, rig]);
  // Into the opening shot the still and the live frame are the same pixels,
  // so the hand-over is a cut: a cross-fade would show the still frozen over
  // a pack that has already started to turn.
  const cutToScene = state.phase === "arriving";
  const settleEarly = () => {
    if (state.phase === "arriving") dispatch({ type: "ARRIVED" });
  };

  return (
    <main
      ref={stage}
      className="pack-stage relative min-h-[100svh] overflow-x-clip bg-[#fafbf9] text-[#272a29]"
      data-phase={state.phase}
    >
      {/* The scene's views have no visible heading; this names the page for
          heading navigation. The list and the pages bring their own. */}
      {webgl === "yes" && !listShown && state.phase !== "unfolded" && (
        <h1 className="sr-only">{pack.name}</h1>
      )}
      {/* The stage: a white studio sweep, brightest behind the pack. It is
          there under the still too, so the hand-over changes nothing behind
          the pack. */}
      {showScene && (
        <div
          className="pack-backdrop absolute inset-0 transition-opacity duration-300 [transition-timing-function:var(--ease-strong)]"
          style={{ opacity: presence === "present" ? 0 : 1 }}
          aria-hidden="true"
        />
      )}
      {/* The pack, as a still of the entrance's first frame (or its rest under
          reduced motion), from the moment the HTML arrives until the live
          scene has rendered the same pose. Hidden up front for card links and
          opened sessions (see the inline script in the layout). */}
      {!initialRoute && (
        <div
          ref={poster}
          className="pack-poster"
          data-shown={showPoster ? "1" : "0"}
          data-cut={cutToScene ? "1" : undefined}
          data-slow={slowLoad ? "" : undefined}
          aria-hidden="true"
        >
          {!posterGone && (
            <>
              {/* The shot's first frame, rendered by the scene itself at the camera's
                  vertical field: height-matched it is the live frame, pixel for
                  pixel. Plain img by design (no optimizer round trip on the
                  critical path). It fades in and pushes in from its first paint
                  (PREROLL_CSS, in the HTML so it runs before any script), and the
                  scene's lens follows the same clock, so the cut lands mid-move. */}
              <style>{PREROLL_CSS}</style>
              <picture className="pack-poster-motion">
                <source media="(max-width: 599px)" srcSet="/pack-open-m@2x.webp" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/pack-open.webp"
                  srcSet="/pack-open.webp 1x, /pack-open@2x.webp 2x"
                  alt=""
                  decoding="async"
                  fetchPriority="high"
                />
              </picture>
              {/* Releases the arrival once the image is in (see STILL_READY_JS). */}
              <script dangerouslySetInnerHTML={{ __html: STILL_READY_JS }} />
              {/* The settled pack: the still under reduced motion, and on a slow
                  load once the push-in has run out (slowLoad), where it floats
                  and turns slowly, one wrapper per motion. */}
              <div className="pack-poster-rest">
                <div className="pack-poster-turn">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={restStill}
                    className="pack-poster-still"
                    src="/pack-rest.webp"
                    alt=""
                    decoding="async"
                    // Low: React would otherwise preload it at the head's
                    // priority on every visit, though it shows only on a slow
                    // load or under reduced motion.
                    fetchPriority="low"
                  />
                  {/* The same still without its shadow, held while the live pack
                      fades in (see the CSS). */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="pack-poster-still pack-poster-solid"
                    src="/pack-rest.webp"
                    alt=""
                    decoding="async"
                    fetchPriority="low"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      )}
      {showScene && (
        <div
          className="pack-canvas absolute inset-x-0 top-0 h-[100svh] transition-opacity duration-300 [transition-timing-function:var(--ease-strong)]"
          style={{
            opacity: sceneHidden ? 0 : 1,
            pointerEvents: sceneHidden ? "none" : "auto",
            transitionDelay: presence === "present" ? "150ms" : "0ms",
            transitionDuration: cutToScene ? "0ms" : undefined,
          }}
          aria-hidden="true"
          onPointerDown={settleEarly}
        >
          {SceneView && (
            <SceneBoundary onFailed={onSceneFailed}>
              <SceneView
                state={state}
                github={github}
                dispatch={dispatch}
                rig={rig}
                reducedMotion={reducedMotion}
                covered={listOpen}
                calendar={calendar}
                calendarRange={calendarRange}
                onCalendar={onCalendar}
                game={game}
                onTile={onTile}
                tooltipRef={tooltip}
                onHover={onHover}
                willArrive={arrivePlan}
                onBeat={onBeat}
                onReady={onSceneReady}
                onTexturesReady={onTexturesReady}
                onFailed={onSceneFailed}
              />
            </SceneBoundary>
          )}
        </div>
      )}

      {/* A day on the printed calendar: the scene keeps this anchored to its cell. */}
      {showScene && (
        <div
          ref={tooltip}
          className="pack-tooltip"
          data-shown={calendarDay ? "1" : "0"}
          data-place="above"
          role="tooltip"
          id="calendar-day"
          aria-hidden={!calendar}
        >
          {calendarDay && (
            <div className="pack-tooltip-card">
              <span className="pack-tooltip-date">{longDate(calendarDay)}</span>
              <span className="pack-tooltip-count">{calendarCount}</span>
            </div>
          )}
        </div>
      )}

      {/* The page a card becomes. */}
      {/* While unfolded it shows the state's page, so a page swapped in from
          another (Write to me, from /work) draws at once; leaving, the last one. */}
      {presence !== "gone" && (
        <UnfoldedPage
          card={state.phase === "unfolded" ? cards[state.index] : shownCard.current}
          route={unfoldedRoute ?? shownRoute.current}
          presence={presence === "present" ? "present" : presence}
          direct={directPage.current}
          onReturn={onPageReturn}
          onSwap={onPageSwap}
          soundToggle={pageSound}
        />
      )}

      {/* Bottom: one quiet line and the controls, outside the card. */}
      <div
        className="pack-hud pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center"
        data-sealed={sealedRow ? "" : undefined}
        hidden={hudHidden}
      >
        {/* One hint for every phase, so it changes in place. On the GitHub
            card's reverse it fades out before the calendar's range comes up
            in its place (the range waits for it, see the CSS). In the phone
            hand its line stays reserved, so the row above it does not drop
            once the swipe hint has gone. */}
        {(hintM.text || (narrow && state.phase === "hand")) && (
          <p
            data-row="hint"
            className="pack-fade-in min-h-[1.6em] text-[13px] leading-[1.6] text-[#6a6e69]"
            aria-hidden="true"
          >
            <span
              className={`morphable${hintM.morphing ? " morphing" : ""}${hintM.leaving ? " leaving" : ""}`}
            >
              {hintM.text}
            </span>
          </p>
        )}

        {/* Through the opening the row keeps its place, faded out and out of
            the tab order, so the hint above it does not drop as it goes. */}
        {sealedRow && (
          <div
            data-row="sealed"
            className={`flex items-center gap-7 text-[13px] transition-[opacity,visibility] duration-150 [transition-timing-function:var(--ease-strong)] ${state.phase === "opening" ? "pointer-events-none invisible opacity-0" : "pointer-events-auto"}`}
          >
            {/* The opening affordance appears as the pack comes to rest. */}
            {(invitedNow || state.phase === "opening") && (
              <button
                type="button"
                ref={openButton}
                className="press pack-text-action pack-fade-in min-h-11 px-1 text-[#272a29]"
                onClick={() => {
                  // Pressed while the opening shot still lands: the pack
                  // opens from rest once it has (see openQueued).
                  openedByButton.current = true;
                  if (state.phase === "arriving") openQueued.current = true;
                  else dispatch({ type: "OPEN" });
                }}
              >
                Open the pack
              </button>
            )}
            {/* After a put-away this row returns with a fade; at first paint it does not. */}
            <button
              type="button"
              ref={sealedListButton}
              className={`press pack-text-action pack-text-action-quiet min-h-11 px-1 text-[#6a6e69]${packedAway ? " pack-fade-in-place" : ""}`}
              onClick={openList}
            >
              View as a list
            </button>
          </div>
        )}

        {state.phase === "hand" && (
          <ul className="sr-only" aria-label="Cards">
            {cards.map((card, i) => (
              <li key={card.id}>
                <button
                  type="button"
                  ref={(el) => {
                    cardButtons.current[i] = el;
                  }}
                  aria-label={`Pick up ${card.title}, ${rarityLabel[card.rarity]}`}
                  onClick={() => dispatch({ type: "PICK", index: i, via: keyed() })}
                  onFocus={() => dispatch({ type: "FOCUS", index: i, via: "keyboard" })}
                >
                  {card.title}
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* On a phone this row stands above the hint (DOM and tab order
            unchanged), so the hint sits right above the pills, where it
            sits above an open card's controls: a pick never moves it. */}
        {state.phase === "hand" && (
          <div
            data-row="hand"
            className={`pack-fade-in-place pointer-events-auto flex items-center gap-7 text-[13px] text-[#6a6e69]${narrow ? " order-first" : ""}`}
          >
            <button
              type="button"
              className="press pack-text-action pack-text-action-quiet min-h-11 px-1"
              onClick={openList}
            >
              View as a list
            </button>
            <button
              type="button"
              className="press pack-text-action pack-text-action-quiet min-h-11 px-1"
              onClick={(e) => {
                if (onSwapSpot(e)) return;
                stampSwap(e);
                replayedAt.current = e.timeStamp;
                setPackedAway(true);
                dispatch({ type: "REPLAY" });
              }}
            >
              Put the pack away
            </button>
          </div>
        )}
        {/* On a phone the pills sit at the bottom, where an open card's
            controls stand: their arrows land exactly on these. */}
        {state.phase === "hand" && narrow && (
          <div
            data-row="pills"
            className="pack-hand-controls pointer-events-auto flex items-center gap-2"
          >
            <button
              type="button"
              className={`pack-pill${arrowFade}`}
              data-carry=""
              aria-label="Previous card"
              aria-disabled={state.focus === 0 || undefined}
              onClick={() => {
                if (state.focus !== 0) dispatch({ type: "STEP", delta: -1, via: keyed() });
              }}
            >
              ←
            </button>
            {/* The label stays put while the hand moves under it; the name
                carries the card. */}
            <button
              type="button"
              className="pack-pill pack-pill-primary pack-fade-in-place"
              aria-label={`Pick up ${cards[state.focus].title}`}
              onClick={(e) => {
                if (onSwapSpot(e)) return;
                stampSwap(e);
                dispatch({ type: "PICK", index: state.focus, via: keyed() });
              }}
            >
              Pick up
            </button>
            <button
              type="button"
              className={`pack-pill${arrowFade}`}
              data-carry=""
              aria-label="Next card"
              aria-disabled={state.focus === cards.length - 1 || undefined}
              onClick={() => {
                if (state.focus !== cards.length - 1)
                  dispatch({ type: "STEP", delta: 1, via: keyed() });
              }}
            >
              →
            </button>
          </div>
        )}

        {state.phase === "inspecting" && current && (
          <div data-row="inspect" className="pack-inspect-controls pointer-events-auto">
            <button
              type="button"
              className={`pack-pill${arrowFade}`}
              data-carry=""
              aria-label="Previous card"
              aria-disabled={state.index === 0 || undefined}
              onClick={() => {
                if (state.index !== 0) dispatch({ type: "STEP", delta: -1, via: keyed() });
              }}
            >
              ←
            </button>
            {/* Both labels share the pill and cross-fade; the name changes at once. */}
            <button
              type="button"
              ref={flipButton}
              className="pack-pill pack-pill-primary pack-fade-in-place"
              aria-label={state.side === "front" ? "Turn card" : "Turn back"}
              onClick={(e) => {
                if (onSwapSpot(e)) return;
                dispatch({ type: "FLIP", via: keyed() });
              }}
            >
              <span className="pack-swap" aria-hidden="true">
                <span data-shown={state.side === "front" ? "1" : "0"}>Turn card</span>
                <span data-shown={state.side === "back" ? "1" : "0"}>Turn back</span>
              </span>
            </button>
            <div className="pack-inspect-context">
              {/* The card's action is printed on its reverse, and the print is a
                  link (see the scene). This copy is for keyboards and screen
                  readers, shown when focused, so the action is never on
                  screen twice. */}
              {action?.kind === "unfold" && (
                <button
                  type="button"
                  className="pack-inspect-action pack-pill pack-pill-primary sr-only focus-visible:not-sr-only"
                  onClick={() => dispatch({ type: "UNFOLD", route: action.route, via: keyed() })}
                >
                  {action.label}
                  <span aria-hidden="true">{"\u00a0→"}</span>
                </button>
              )}
              {action?.kind === "external" && (
                <a
                  className="pack-inspect-action pack-pill pack-pill-primary plain sr-only focus-visible:not-sr-only"
                  href={action.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {action.label}
                  <span aria-hidden="true">{"\u00a0↗"}</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
              {/* The rows that are links, for keyboards and screen readers. */}
              {rowActions.map((row) => (
                <a
                  key={row.href}
                  className="pack-inspect-action pack-pill plain sr-only focus-visible:not-sr-only"
                  href={row.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {row.title}
                  <span aria-hidden="true">{"\u00a0↗"}</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ))}
              {/* The calendar's range: half a year at a time; the dates are
                  printed on the card. One pill pages to the other half and
                  changes its label in place, as Turn card does. */}
              {calendarShown && github && (
                <div
                  data-row="range"
                  className="pack-calendar-range pack-fade-in-place pointer-events-auto flex items-center gap-2"
                >
                  <button
                    type="button"
                    className="pack-pill"
                    aria-label={calendarRange === 0 ? "Earlier weeks" : "Later weeks"}
                    aria-disabled={(calendarRange === 0 && !canGoEarlier) || undefined}
                    onClick={() => {
                      if (calendarRange === 0 && !canGoEarlier) return;
                      showRange(calendarRange === 0 ? 1 : 0);
                    }}
                  >
                    <span className="pack-swap" aria-hidden="true">
                      <span data-shown={calendarRange === 0 ? "1" : "0"}>‹ Earlier</span>
                      <span data-shown={calendarRange === 1 ? "1" : "0"}>Later ›</span>
                    </span>
                  </button>
                </div>
              )}
              {gameShown && pairs && (
                <div
                  data-row="range"
                  className="pack-calendar-range pack-fade-in-place pointer-events-auto flex items-center gap-3 text-[13px] text-[#6a6e69]"
                >
                  <span role="status" className="[font-variant-numeric:tabular-nums]">
                    {pairsLine(pairs)}
                  </span>
                  <button type="button" className="pack-pill" onClick={shufflePairs}>
                    {pairsDone(pairs) ? "Play again" : "Shuffle"}
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="pack-pill pack-fade-in-place" onClick={putBack}>
              Put back
            </button>
            <button
              type="button"
              className={`pack-pill${arrowFade}`}
              data-carry=""
              aria-label="Next card"
              aria-disabled={state.index === cards.length - 1 || undefined}
              onClick={() => {
                if (state.index !== cards.length - 1)
                  dispatch({ type: "STEP", delta: 1, via: keyed() });
              }}
            >
              →
            </button>
          </div>
        )}

        {/* The pairs game for keyboards and screen readers: one tab stop, arrows
            move, Enter turns the tile, which is marked on the card. */}
        {gameShown && pairs && (
          <div
            ref={tileGrid}
            role="group"
            aria-label="Find the pairs. Twelve cards, face down. Arrow keys move, Enter turns one over."
            className="sr-only pointer-events-auto"
            onKeyDown={onTileKey}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setTileFocus(null);
            }}
          >
            {pairs.deck.map((kind, i) => (
              <button
                type="button"
                key={i}
                data-tile={i}
                tabIndex={(tileFocus ?? 0) === i ? 0 : -1}
                aria-label={`Card ${i + 1}, ${faceUp(pairs, i) ? PAIR_NAMES[kind] : "face down"}${pairs.won[i] ? ", found" : ""}`}
                onFocus={() => setTileFocus(i)}
                onClick={() => pressTile(i, true)}
              />
            ))}
          </div>
        )}

        {/* The contribution calendar for keyboards and screen readers: one tab
            stop, arrow keys move between days, Escape leaves. The chosen day is
            marked on the card and described in the tooltip. */}
        {calendarShown && github && (
          <div
            ref={calendarGrid}
            role="grid"
            aria-label={`GitHub contribution calendar, ${rangeLabel(github, calendarRange)}, ${github.total} contributions in the last year. Arrow keys move between days; Page Up and Page Down change the half year.`}
            aria-describedby={calendar ? "calendar-day" : undefined}
            className="sr-only pointer-events-auto"
            onKeyDown={onGridKey}
          >
            {Array.from({ length: 7 }, (_, day) => (
              <div role="row" key={day}>
                {Array.from({ length: cols }, (_, w) => {
                  const active = activeCell.week === w && activeCell.day === day;
                  return (
                    <button
                      type="button"
                      role="gridcell"
                      key={w}
                      data-week={w}
                      data-day={day}
                      tabIndex={active ? 0 : -1}
                      aria-label={dayLabels?.[day]?.[w]}
                      onFocus={() => setCalendar({ week: w, day, source: "keyboard" })}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Where a row that just left fades out (see "Rows that leave fade out
          where they stood"). React never renders into it. Over the controls,
          under the list and the unfolded pages (z-20), so a fading copy never
          draws over either. */}
      <div
        ref={ghostLayer}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 text-center"
      />

      {/* Status line: identity left, the sound toggle right. It appears with
          the invitation, once the pack has come to rest, and stays through
          the opening, so the toggle is there for its sounds; its fade plays
          once. On wide screens it stays visible; on a phone the rising card
          passes under it, so it steps aside until the hand. Last in the DOM
          on purpose: keys reach the cards and the controls first and the
          toggle after them; its position is absolute either way. */}
      {(state.phase === "hand" ||
        invitedNow ||
        state.phase === "opening" ||
        state.phase === "inspecting") &&
        !hudHidden && (
          <div
            data-row="status"
            className={`pack-fade-in pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 px-4 pt-[max(1.1rem,env(safe-area-inset-top))] font-mono text-[11px] uppercase tracking-[0.1em] text-[#6a6e69] transition-[opacity,visibility] duration-150 [transition-timing-function:var(--ease-strong)] sm:gap-4 sm:px-6 sm:tracking-[0.14em]${narrow && state.phase === "opening" ? " invisible opacity-0" : ""}`}
          >
            <span data-identity className="flex items-center gap-2.5">
              <PEMark size={16} />
              <span>{pack.name}</span>
              {/* The open card as text: for keyboards and screen readers (the
                list is one step back for everyone else), shown when focused. */}
              {state.phase === "inspecting" && (
                <button
                  type="button"
                  ref={readTextButton}
                  className="pointer-events-auto press pack-text-action pack-action-type sr-only min-h-11 whitespace-nowrap text-[#272a29] focus-visible:not-sr-only focus-visible:ml-3"
                  onClick={openList}
                >
                  Read as text
                </button>
              )}
            </span>
            <SoundToggle
              on={sound}
              onToggle={(e) => {
                if (!onSwapSpot(e)) toggleSound();
              }}
            />
          </div>
        )}

      <p className="sr-only" role="status" aria-live="polite">
        {state.phase === "hand" && "Five cards ready. Pick a card up, turn it over, read it."}
        {state.phase === "inspecting" &&
          current &&
          `${current.title}, ${rarityLabel[current.rarity]}. ${state.side === "front" ? `${current.frontSummary.replace(/\n/g, " ")} Turn it over to read the rest.` : `${current.reverseHeading} ${reverseText(current).join(" ")}`}`}
        {state.phase === "opening" && "Pack opened."}
        {state.phase === "sealed" && resealed && "Pack sealed."}
        {state.phase === "unfolded" &&
          current &&
          (current.detailRoute === "/contact" ? "Contact page." : "Work page.")}
      </p>

      {/* Text-first collection: the no-WebGL fallback and "View as a list". Real HTML either way.
          While it fades out after Back to the pack it is still drawn, but
          already out of the accessibility tree and the tab order. */}
      <section
        ref={listSection}
        data-pack-list=""
        aria-label="The five cards"
        aria-hidden={webgl === "unknown" ? undefined : !listShown}
        onClickCapture={(e) => {
          // A link here opens another page: Back from it finds the list where
          // it was left (see the mount effect).
          if (listOpen && listEntry().packList && (e.target as Element).closest("a[href]"))
            window.history.replaceState({ ...listEntry(), packListY: window.scrollY }, "");
        }}
        className={
          listDrawn
            ? `pack-list relative z-20 min-h-[100svh] bg-[#f7f8f3] text-[#272a29]${listShown ? "" : " pack-list-leaving"}`
            : "sr-only"
        }
      >
        {/* The pages' measure, mark and heading scale: the list is a page too. */}
        <div className="mx-auto max-w-[48rem] px-6 pb-20 pt-[max(1.25rem,env(safe-area-inset-top))]">
          {listDrawn && (
            <div className="pack-list-bar sticky top-0 z-10 flex items-center justify-between gap-4 bg-[#f7f8f3] pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] font-mono text-[11px] uppercase tracking-[0.14em] text-[#6a6e69]">
              <span data-identity className="flex items-center gap-2.5">
                <PEMark size={16} />
                <span>{pack.name}</span>
              </span>
              <span className="flex items-center gap-1">
                {state.phase !== "fallback" && (
                  <button
                    type="button"
                    tabIndex={listShown ? undefined : -1}
                    className="press pack-text-action pack-action-type min-h-11 text-[#272a29]"
                    onClick={(e) => {
                      stampSwap(e);
                      leaveList();
                    }}
                  >
                    Back to the pack
                  </button>
                )}
                {pageSound}
              </span>
            </div>
          )}
          <header className="mt-10">
            {/* The page's heading when the list is what is on screen (or the
                server's page at /); a section heading under a page's own h1. */}
            <ListHeading
              ref={listHeading}
              tabIndex={-1}
              className="text-[32px] font-medium leading-[1.1] tracking-[-0.02em] outline-none sm:text-[40px]"
            >
              Five cards, as a list
            </ListHeading>
            {state.phase === "fallback" && (
              <p className="mt-2 text-[15px] leading-[1.6] text-[#6a6e69]">{FALLBACK_INTRO}</p>
            )}
          </header>
          <ol className="mt-8 flex flex-col">
            {cards.map((card, i) => (
              <li key={card.id} className="border-t border-[#dfe3dd] py-8">
                <h2
                  ref={(el) => {
                    listCards.current[i] = el;
                  }}
                  tabIndex={-1}
                  className="scroll-mt-24 text-[20px] font-medium tracking-[-0.01em] outline-none"
                >
                  {card.title}
                </h2>
                {/* The reverse's own heading, unless it only says the title again. */}
                {card.reverseHeading !== `${card.title}.` && (
                  <p className="mt-1 text-[17px] font-medium leading-[1.4] tracking-[-0.01em]">
                    {card.reverseHeading}
                  </p>
                )}
                {/* The card's own paragraphs, beside a small print of its art on wide screens. */}
                <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
                  {listDrawn && (
                    // The 420 × 525 cover (already cached by the scene's
                    // first images), not the 800 × 1000 poster, for a 96 px box.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={artSrc(card.artAsset).cover}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width={96}
                      height={120}
                      className="h-[120px] w-[96px] shrink-0 rounded-[4px] border border-[#cfd5cd] object-cover"
                    />
                  )}
                  <div className="flex min-w-0 flex-col gap-3 text-[16px] leading-[1.6]">
                    {card.reverseBody.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                    {card.reverseRows?.map((row) => (
                      <p key={row.title}>
                        {row.href ? (
                          <a
                            href={row.href}
                            tabIndex={listShown || webgl === "unknown" ? undefined : -1}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {row.title}
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        ) : (
                          row.title
                        )}
                        , {row.note}.{row.text && ` ${row.text}`}
                      </p>
                    ))}
                  </div>
                </div>
                {card.primaryAction?.kind === "external" && (
                  <a
                    href={card.primaryAction.href}
                    tabIndex={listShown || webgl === "unknown" ? undefined : -1}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block text-[15px] font-medium"
                  >
                    {card.primaryAction.label} <span aria-hidden="true">↗</span>
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
                {card.primaryAction?.kind === "unfold" && (
                  <a
                    href={card.primaryAction.route}
                    tabIndex={listShown || webgl === "unknown" ? undefined : -1}
                    className="mt-3 inline-block text-[15px] font-medium"
                  >
                    {card.primaryAction.label} <span aria-hidden="true">→</span>
                  </a>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>
      {process.env.NODE_ENV !== "production" &&
        entryParams.current?.get("debug") === "entrance" && <EntranceScrubber />}
      {process.env.NODE_ENV !== "production" && entryParams.current?.get("soundlab") && (
        <SoundLab />
      )}
    </main>
  );
}
