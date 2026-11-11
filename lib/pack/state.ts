/**
 * Discrete interaction state for the pack experience. This reducer is the
 * single source of truth for WHICH state we are in; it never holds per-frame
 * values (tear progress, tilt, pointer position live in refs on the scene).
 * Animation completion is reported back as events, so a chain of timers is
 * never the thing that decides the next state.
 */
import { cards, SET_SIZE } from "../cards";

export type Side = "front" | "back";
/** How a move was started, when it matters for pace: keys never wait on pointer-paced motion. */
export type EventVia = "keyboard" | "gesture";
export type DetailRoute = "/work" | "/contact";

/** The card whose reverse unfolds into a given route. */
export const indexForRoute = (route: DetailRoute): number =>
  Math.max(
    0,
    cards.findIndex((c) => c.detailRoute === route),
  );

export type PackState = (
  | { phase: "loading" }
  /** The skinned pack is entering the stage; opening waits for it to settle. */
  | { phase: "arriving" }
  | { phase: "sealed" }
  | { phase: "tearing" }
  | { phase: "opening" }
  | { phase: "hand"; focus: number }
  | { phase: "inspecting"; index: number; side: Side }
  | { phase: "unfolded"; index: number; route: DetailRoute }
  | { phase: "fallback" }
) & {
  /** Set on the state a key or a swipe produced; absent otherwise. */
  via?: EventVia;
};

export type PackEvent =
  /** The scene has rendered its first correct frame. `arrive` plays the entrance. */
  | { type: "SCENE_READY"; arrive: boolean }
  /** The entrance finished, or was settled early by the visitor. */
  | { type: "ARRIVED" }
  /** WebGL unavailable, context lost for good, or the module failed to load. */
  | { type: "SCENE_FAILED" }
  /** Pointer started dragging the tear strip. */
  | { type: "TEAR_START" }
  /** Pointer released below the commitment threshold (or cancelled). */
  | { type: "TEAR_CANCEL" }
  /** Tear committed: by drag past threshold, or native open button/keyboard. */
  | { type: "OPEN" }
  /** The opening timeline finished; the fan is in place. */
  | { type: "OPENING_COMPLETE" }
  /** Skip the ceremony ("View collection", session already opened, direct link). */
  | { type: "SHOW_HAND"; focus?: number }
  /** Focus within the hand (a card's button took focus). */
  | { type: "FOCUS"; index: number; via?: EventVia }
  /** Lift a card into inspection. `side` lets a direct link open the reverse. */
  | { type: "PICK"; index: number; side?: Side; via?: EventVia }
  | { type: "FLIP"; via?: EventVia }
  /** Previous/next while inspecting keeps the side; in the hand it moves focus. */
  | { type: "STEP"; delta: 1 | -1; via?: EventVia }
  | { type: "PUT_BACK"; via?: EventVia }
  | { type: "UNFOLD"; route: DetailRoute }
  /** Page folds back into the card, landing on its reverse. */
  | { type: "REFOLD"; via?: EventVia }
  /** Fresh sealed pack. */
  | { type: "REPLAY" };

const clampIndex = (i: number): number => Math.max(0, Math.min(SET_SIZE - 1, i));

export const initialPackState: PackState = { phase: "loading" };

/**
 * Pure transition function. Unknown (state, event) pairs return the same
 * state object so callers can detect "nothing happened" by identity.
 */
export function packReducer(state: PackState, event: PackEvent): PackState {
  switch (event.type) {
    case "SCENE_FAILED":
      return state.phase === "fallback" ? state : { phase: "fallback" };

    case "SCENE_READY":
      return state.phase === "loading"
        ? event.arrive
          ? { phase: "arriving" }
          : { phase: "sealed" }
        : state;

    case "ARRIVED":
      return state.phase === "arriving" ? { phase: "sealed" } : state;

    case "TEAR_START":
      return state.phase === "sealed" ? { phase: "tearing" } : state;

    case "TEAR_CANCEL":
      return state.phase === "tearing" ? { phase: "sealed" } : state;

    case "OPEN":
      return state.phase === "sealed" || state.phase === "tearing" ? { phase: "opening" } : state;

    case "OPENING_COMPLETE":
      return state.phase === "opening" ? { phase: "hand", focus: 2 } : state;

    case "SHOW_HAND":
      if (state.phase === "fallback") return state;
      return { phase: "hand", focus: clampIndex(event.focus ?? 2) };

    case "FOCUS": {
      // Focus that merely confirms the current card is not a change: a new
      // state here would restart the hand's choreography mid-flight.
      if (state.phase !== "hand") return state;
      const focus = clampIndex(event.index);
      return focus === state.focus ? state : { phase: "hand", focus, via: event.via };
    }

    case "PICK": {
      if (state.phase === "hand" || state.phase === "inspecting") {
        return {
          phase: "inspecting",
          index: clampIndex(event.index),
          side: event.side ?? "front",
          via: event.via,
        };
      }
      // Direct links and "already opened" sessions may pick straight from sealed.
      if (state.phase === "sealed" || state.phase === "loading" || state.phase === "arriving") {
        return {
          phase: "inspecting",
          index: clampIndex(event.index),
          side: event.side ?? "back",
          via: event.via,
        };
      }
      return state;
    }

    case "FLIP":
      return state.phase === "inspecting"
        ? { ...state, side: state.side === "front" ? "back" : "front", via: event.via }
        : state;

    case "STEP": {
      if (state.phase === "inspecting") {
        const index = clampIndex(state.index + event.delta);
        return index === state.index ? state : { ...state, index, via: event.via };
      }
      if (state.phase === "hand") {
        const focus = clampIndex(state.focus + event.delta);
        return focus === state.focus ? state : { phase: "hand", focus, via: event.via };
      }
      return state;
    }

    case "PUT_BACK":
      return state.phase === "inspecting"
        ? { phase: "hand", focus: state.index, via: event.via }
        : state;

    case "UNFOLD": {
      if (state.phase === "fallback") return state;
      const index = state.phase === "inspecting" ? state.index : indexForRoute(event.route);
      return { phase: "unfolded", index, route: event.route };
    }

    case "REFOLD":
      return state.phase === "unfolded"
        ? { phase: "inspecting", index: state.index, side: "back", via: event.via }
        : state;

    case "REPLAY":
      return state.phase === "hand" || state.phase === "inspecting" ? { phase: "sealed" } : state;
  }
}

/** True while cards are still hidden inside the pack (nothing selectable). */
export const cardsHidden = (s: PackState): boolean =>
  s.phase === "loading" ||
  s.phase === "arriving" ||
  s.phase === "sealed" ||
  s.phase === "tearing" ||
  s.phase === "opening";

/** The card the visitor is currently on, if any. */
export const currentIndex = (s: PackState): number | null =>
  s.phase === "inspecting" || s.phase === "unfolded"
    ? s.index
    : s.phase === "hand"
      ? s.focus
      : null;
