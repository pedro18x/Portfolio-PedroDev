/**
 * The PE mark: two fanned cards, P in front (left, −10°), E behind (right,
 * +8°). Paper fill, 3-unit ink stroke, 4-unit corner radius on a 64-unit
 * grid; letters Geist Sans 600 at 19 units. Below 16 px use the E card alone.
 * Same geometry as components/pack/pe-mark.tsx; keep them in sync.
 */
export const MARK_INK = "#272a29";
export const MARK_PAPER = "#f7f8f3";
export const MARK_CHAMPAGNE = "#a8955c";
export const MARK_CHAMPAGNE_PAPER = "#fbf7ea";

interface MarkCard {
  x: number;
  y: number;
  rot: number; // degrees
  cx: number; // rotation centre
  cy: number;
  letter: string;
  lx: number;
  ly: number;
}

/** E first so it sits behind P. */
const CARDS: MarkCard[] = [
  { x: 31, y: 11, rot: 8, cx: 44, cy: 30, letter: "E", lx: 44, ly: 37 },
  { x: 7, y: 15, rot: -10, cx: 20, cy: 34, letter: "P", lx: 20, ly: 41 },
];

export function drawMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  sansFamily: string,
  color = MARK_INK,
  inverse = MARK_PAPER,
): void {
  const k = size / 64;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 19px ${sansFamily}`;
  for (const c of CARDS) {
    ctx.save();
    ctx.translate(c.cx, c.cy);
    ctx.rotate((c.rot * Math.PI) / 180);
    ctx.translate(-c.cx, -c.cy);
    ctx.beginPath();
    ctx.roundRect(c.x, c.y, 26, 38, 4);
    ctx.fillStyle = inverse;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(c.letter, c.lx, c.ly);
    ctx.restore();
  }
  ctx.restore();
}
