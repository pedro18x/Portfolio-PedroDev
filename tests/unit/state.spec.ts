import { expect, test } from "@playwright/test";
import { packReducer, type PackEvent, type PackState } from "../../lib/pack/state";

/** One state per phase, as the reducer produces them. */
const PHASES: PackState[] = [
  { phase: "loading" },
  { phase: "arriving" },
  { phase: "sealed" },
  { phase: "tearing" },
  { phase: "opening" },
  { phase: "hand", focus: 2 },
  { phase: "inspecting", index: 1, side: "front" },
  { phase: "unfolded", index: 4, route: "/work" },
  { phase: "fallback" },
];

const EVENTS: PackEvent[] = [
  { type: "SCENE_READY", arrive: true },
  { type: "SCENE_READY", arrive: false },
  { type: "ARRIVED" },
  { type: "SCENE_FAILED" },
  { type: "TEAR_START" },
  { type: "TEAR_CANCEL" },
  { type: "OPEN" },
  { type: "OPENING_COMPLETE" },
  { type: "SHOW_HAND" },
  { type: "FOCUS", index: 3 },
  { type: "PICK", index: 0 },
  { type: "FLIP" },
  { type: "STEP", delta: 1 },
  { type: "PUT_BACK" },
  { type: "UNFOLD", route: "/contact" },
  { type: "REFOLD" },
  { type: "REPLAY" },
];

/**
 * Every transition the reducer makes, as "phase + event → phase". Any pair
 * missing here must return the very same state object: callers (React, the
 * choreographer, which restarts on a new state) rely on that identity.
 */
const MOVES: Record<string, string> = {
  "loading SCENE_READY(arrive)": "arriving",
  "loading SCENE_READY": "sealed",
  "arriving ARRIVED": "sealed",
  "sealed TEAR_START": "tearing",
  "tearing TEAR_CANCEL": "sealed",
  "sealed OPEN": "opening",
  "tearing OPEN": "opening",
  "opening OPENING_COMPLETE": "hand",
  "hand FOCUS": "hand",
  "hand PICK": "inspecting",
  "inspecting PICK": "inspecting",
  "sealed PICK": "inspecting",
  "loading PICK": "inspecting",
  "arriving PICK": "inspecting",
  "inspecting FLIP": "inspecting",
  "inspecting STEP": "inspecting",
  "hand STEP": "hand",
  "inspecting PUT_BACK": "hand",
  "unfolded REFOLD": "inspecting",
  "hand REPLAY": "sealed",
  "inspecting REPLAY": "sealed",
};
const key = (s: PackState, e: PackEvent) =>
  `${s.phase} ${e.type}${e.type === "SCENE_READY" && e.arrive ? "(arrive)" : ""}`;

test.describe("pack reducer", () => {
  test("every phase and event: the listed moves, and the same object otherwise", () => {
    for (const s of PHASES) {
      for (const e of EVENTS) {
        const next = packReducer(s, e);
        const k = key(s, e);
        // SCENE_FAILED, SHOW_HAND and UNFOLD act from many phases: checked below.
        if (e.type === "SCENE_FAILED" || e.type === "SHOW_HAND" || e.type === "UNFOLD") continue;
        if (k in MOVES) expect(next.phase, k).toBe(MOVES[k]);
        else expect(next, k).toBe(s);
      }
    }
  });

  test("a failed scene leaves the list, from anywhere but the list itself", () => {
    for (const s of PHASES) {
      const next = packReducer(s, { type: "SCENE_FAILED" });
      if (s.phase === "fallback") expect(next).toBe(s);
      else if (s.phase !== "unfolded") expect(next).toEqual({ phase: "fallback" });
    }
  });

  test("the hand and pages open from every phase but the list", () => {
    for (const s of PHASES) {
      const hand = packReducer(s, { type: "SHOW_HAND", focus: 9 });
      const page = packReducer(s, { type: "UNFOLD", route: "/contact" });
      if (s.phase === "fallback") {
        expect(hand).toBe(s);
        expect(page).toBe(s);
      } else {
        expect(hand).toEqual({ phase: "hand", focus: 4 });
        expect(page.phase).toBe("unfolded");
      }
    }
  });

  test("a pick from the sealed pack opens the reverse, from the hand the front", () => {
    expect(packReducer({ phase: "sealed" }, { type: "PICK", index: 3 })).toMatchObject({
      phase: "inspecting",
      index: 3,
      side: "back",
    });
    expect(packReducer({ phase: "hand", focus: 2 }, { type: "PICK", index: 3 })).toMatchObject({
      phase: "inspecting",
      index: 3,
      side: "front",
    });
  });

  test("focus and steps clamp, and a step past either end changes nothing", () => {
    const first: PackState = { phase: "hand", focus: 0 };
    const last: PackState = { phase: "inspecting", index: 4, side: "back" };
    expect(packReducer(first, { type: "STEP", delta: -1 })).toBe(first);
    expect(packReducer(last, { type: "STEP", delta: 1 })).toBe(last);
    expect(packReducer(first, { type: "FOCUS", index: 0 })).toBe(first);
    expect(packReducer(first, { type: "FOCUS", index: 99 })).toEqual({
      phase: "hand",
      focus: 4,
      via: undefined,
    });
  });

  test("a page opened from a card keeps that card; a page folds back to its reverse", () => {
    const inspecting: PackState = { phase: "inspecting", index: 0, side: "back" };
    expect(packReducer(inspecting, { type: "UNFOLD", route: "/contact" })).toMatchObject({
      phase: "unfolded",
      index: 0,
      route: "/contact",
    });
    expect(
      packReducer({ phase: "unfolded", index: 4, route: "/work" }, { type: "REFOLD" }),
    ).toMatchObject({ phase: "inspecting", index: 4, side: "back" });
  });
});

test.describe("a page without the scene", () => {
  const page: PackState = { phase: "unfolded", index: 0, route: "/contact" };

  test("stays where it is when the scene fails, once", () => {
    const failed = packReducer(page, { type: "SCENE_FAILED" });
    expect(failed).toEqual({ ...page, failed: true });
    expect(packReducer(failed, { type: "SCENE_FAILED" })).toBe(failed);
  });

  test("keeps going without it when swapped for the other page", () => {
    const failed = packReducer(page, { type: "SCENE_FAILED" });
    expect(packReducer(failed, { type: "UNFOLD", route: "/work" })).toEqual({
      phase: "unfolded",
      index: 4,
      route: "/work",
      failed: true,
    });
  });

  test("folds back to the list, while a healthy page folds back to its card", () => {
    const failed = packReducer(page, { type: "SCENE_FAILED" });
    expect(packReducer(failed, { type: "REFOLD" })).toEqual({ phase: "fallback" });
    expect(packReducer(page, { type: "REFOLD" })).toMatchObject({
      phase: "inspecting",
      index: 0,
      side: "back",
    });
  });

  test("anywhere else, a failed scene still means the list", () => {
    expect(packReducer({ phase: "hand", focus: 1 }, { type: "SCENE_FAILED" })).toEqual({
      phase: "fallback",
    });
  });
});
