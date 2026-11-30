/**
 * Tap-versus-drag recognition for a single captured pointer. The scene owns
 * one recogniser per interactive object; it never guesses from DOM indices.
 */
import { GESTURE } from "./tunables";

export interface PointerSample {
  x: number;
  y: number;
  t: number; // ms
}

export interface Gesture {
  pointerId: number;
  start: PointerSample;
  last: PointerSample;
  /** True once movement passed the drag threshold. */
  dragging: boolean;
}

export const beginGesture = (pointerId: number, x: number, y: number, t: number): Gesture => ({
  pointerId,
  start: { x, y, t },
  last: { x, y, t },
  dragging: false,
});

/** Returns the updated gesture; `dragging` latches once exceeded. */
export function moveGesture(g: Gesture, x: number, y: number, t: number): Gesture {
  const dx = x - g.start.x;
  const dy = y - g.start.y;
  const dragging = g.dragging || Math.hypot(dx, dy) > GESTURE.dragThreshold;
  return { ...g, last: { x, y, t }, dragging };
}

export const gestureDelta = (g: Gesture) => ({
  dx: g.last.x - g.start.x,
  dy: g.last.y - g.start.y,
  dt: Math.max(1, g.last.t - g.start.t),
});

/** Guard that swallows the click a browser fires after a drag ends. */
export class ClickSuppressor {
  private until = 0;
  suppress(now: number) {
    this.until = now + GESTURE.clickSuppressMs;
  }
  isSuppressed(now: number): boolean {
    return now < this.until;
  }
}
