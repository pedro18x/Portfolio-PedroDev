/**
 * Canvas drawing for everything printed on the objects: card fronts, card
 * reverses (full and blank), the pouch, and the tear strip. Browser-only.
 * All text comes from lib/cards.ts; nothing here invents copy.
 */
import {
  cards,
  collectorString,
  pack,
  rarityLabel,
  rarityMark,
  type Card,
  type ReverseRow,
} from "../cards";
import { CARD, PACK } from "./tunables";
import { drawMark } from "./mark";
import { PAIR_KINDS } from "./pairs";
import {
  CALENDAR_INK,
  monthLabels,
  rangeLabel,
  rangeWeeks,
  type GithubSnapshot,
} from "./github-card";

export interface Fonts {
  sans: string;
  mono: string;
}

const INK = "#272a29";
/**
 * The cards' small labels (subject, rarity, number, the calendar's): the
 * site's grey-green, darker (about 7:1 on the paper; the #65715f it replaces
 * was about 5:1). Sized for the smallest the hand gets: a card about 200 css px
 * wide on a 1x screen is 0.4 px a unit, so a 12 unit label came out about 5 px
 * tall and pale (Pedro, 2026-11-13: "you cant barely read some of the text";
 * at 14 to 15 units, "text still looks iffy"). The front's labels are 17 to 19.
 */
const LABEL = "#4c5648";

/** Resolve the site's real font families and wait until they are usable. */
export async function loadFonts(): Promise<Fonts> {
  const root = getComputedStyle(document.documentElement);
  const sans =
    root.getPropertyValue("--font-geist-sans").trim() ||
    getComputedStyle(document.body).fontFamily ||
    "system-ui, sans-serif";
  const mono =
    root.getPropertyValue("--font-geist-mono").trim() ||
    'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  try {
    await Promise.all([
      document.fonts.load(`500 32px ${sans}`),
      document.fonts.load(`600 32px ${sans}`),
      document.fonts.load(`400 32px ${mono}`),
      document.fonts.load(`500 32px ${mono}`),
    ]);
    await document.fonts.ready;
  } catch {
    /* fall through: system fallback fonts still draw */
  }
  return { sans, mono };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [c, ctx];
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  // Any whitespace but a no-break space (U+00A0) is a break: the copy glues
  // words with it to keep them on one line.
  const words = text.split(/[^\S\u00A0]+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const probe = line ? `${line} ${word}` : word;
    if (ctx.measureText(probe).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = probe;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The neutral ASCII "PE" plate: a 10×7 bitmap drawn with "+" and ":" in
 * the mono face, over a faint dot grid. Same plate on every card and on
 * the pack, so materials can be judged independently of illustration.
 */
const DW = 504;
const DH = 704;
const DR = 24;
const PAPER = "#f7f8f3";
/** The front summary's size (design px); two lines close to the foot. */
const FRONT_SIZE = 25;
/** The text plate on the extended and full-art fronts. */
const PLATE_H = 175;
const HAIR = "#dfe3dd";
const SAGE_RULE = "#b8c2b6";
const CHAMP = "#e9dcb4";
const CHAMP_INK = "#a8955c";

export type Layout = "common" | "uncommon" | "rare" | "extended" | "full";

export const layoutOf = (card: Card): Layout =>
  card.finishMask === "border"
    ? "uncommon"
    : card.finishMask === "art-window"
      ? "rare"
      : card.finishMask === "extended"
        ? "extended"
        : card.finishMask === "full-art"
          ? "full"
          : "common";

export interface ArtRect {
  /** Design px, from the card's top-left. */
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

/** Where the art shows through, in design px. */
export function artRect(card: Card): ArtRect {
  switch (layoutOf(card)) {
    case "uncommon":
      return { x: 41, y: 91, w: 422, h: 402, r: 4 };
    case "rare":
      return { x: 0, y: 0, w: DW, h: 500, r: 0 };
    case "extended":
    case "full":
      return { x: 0, y: 0, w: DW, h: DH, r: 0 };
    default:
      return { x: 36, y: 86, w: 432, h: 400, r: 6 };
  }
}

/** The same window as fractions of the card (x, y from the top-left). */
export function artWindow(card: Card): { x: number; y: number; w: number; h: number } {
  const a = artRect(card);
  return { x: a.x / DW, y: a.y / DH, w: a.w / DW, h: a.h / DH };
}

interface TextStyle {
  font: string;
  color: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  spacing?: number; // px in design units
  upper?: boolean;
}

function text(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  st: TextStyle,
): number {
  ctx.font = st.font;
  ctx.fillStyle = st.color;
  ctx.textAlign = st.align ?? "left";
  ctx.textBaseline = st.baseline ?? "alphabetic";
  ctx.letterSpacing = `${st.spacing ?? 0}px`;
  const out = st.upper ? str.toUpperCase() : str;
  ctx.fillText(out, x, y);
  const w = ctx.measureText(out).width;
  ctx.letterSpacing = "0px";
  return w;
}

const mono = (fonts: Fonts, size: number, weight = 400) => `${weight} ${size}px ${fonts.mono}`;
const sans = (fonts: Fonts, size: number, weight = 400) => `${weight} ${size}px ${fonts.sans}`;

function rrect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * A hairline along a face's outer edge, just inside the rounded boundary,
 * so a paper card still has an outline against the near-white stage.
 */
function edgeLine(ctx: CanvasRenderingContext2D, alpha: number, width: number) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = `rgba(39,42,41,${alpha})`;
  rrect(ctx, width / 2, width / 2, DW - width, DH - width, DR - width / 2);
  ctx.stroke();
  ctx.restore();
}

function diagonalGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  stops: [number, string][],
): CanvasGradient {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/**
 * Header row: mark and title. `y` is the row's top. (The collector number
 * is printed once, in the foot row; `right` is kept for the callers' layout.)
 */
function headerRow(
  ctx: CanvasRenderingContext2D,
  fonts: Fonts,
  card: Card,
  x: number,
  y: number,
  _right: number,
  markColor = INK,
  markPaper = PAPER,
) {
  drawMark(ctx, x, y, 26, fonts.sans, markColor, markPaper);
  text(ctx, card.title, x + 26 + 12, y + 13, {
    font: sans(fonts, 20, 500),
    color: INK,
    baseline: "middle",
    spacing: -0.2,
  });
}

/** Foot row: rule, glyph + rarity, "0n / 05". `ruleY` is the rule. */
function footRow(
  ctx: CanvasRenderingContext2D,
  fonts: Fonts,
  card: Card,
  x: number,
  right: number,
  ruleY: number,
  ruleColor: string,
  glyphColor = INK,
) {
  ctx.strokeStyle = ruleColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, ruleY + 0.5);
  ctx.lineTo(right, ruleY + 0.5);
  ctx.stroke();
  const y = ruleY + 12 + 7;
  const gw = text(ctx, rarityMark[card.rarity], x, y, {
    font: mono(fonts, 15),
    color: glyphColor,
    baseline: "middle",
  });
  text(ctx, rarityLabel[card.rarity], x + gw + 8, y, {
    font: mono(fonts, 17, 500),
    color: LABEL,
    baseline: "middle",
    spacing: 0.6,
    upper: true,
  });
  text(ctx, collectorString(card), right, y, {
    font: mono(fonts, 17, 500),
    color: LABEL,
    align: "right",
    baseline: "middle",
    spacing: 0.6,
  });
}

/** Two-line front summary starting at `top` (design px), 1.25 leading. */
function frontLines(
  ctx: CanvasRenderingContext2D,
  fonts: Fonts,
  card: Card,
  x: number,
  top: number,
  size: number,
) {
  const lead = size * 1.25;
  card.frontSummary.split("\n").forEach((line, i) => {
    text(ctx, line, x, top + i * lead + (lead - size) / 2, {
      font: sans(fonts, size),
      color: INK,
      baseline: "top",
      spacing: -0.1,
    });
  });
}

/** Cut the art window out of the face so the video plane shows through. */
function cutout(ctx: CanvasRenderingContext2D, a: ArtRect) {
  ctx.save();
  rrect(ctx, a.x, a.y, a.w, a.h, a.r);
  ctx.clip();
  ctx.clearRect(a.x, a.y, a.w, a.h);
  ctx.restore();
}

/** Repeating stripes inside a rect (etch lines), drawn with low alpha. */
function stripes(
  ctx: CanvasRenderingContext2D,
  a: ArtRect,
  angleDeg: number,
  period: number,
  width: number,
  color: string,
) {
  ctx.save();
  rrect(ctx, a.x, a.y, a.w, a.h, a.r);
  ctx.clip();
  ctx.translate(a.x + a.w / 2, a.y + a.h / 2);
  ctx.rotate((angleDeg * Math.PI) / 180);
  const span = Math.hypot(a.w, a.h);
  ctx.fillStyle = color;
  for (let t = -span; t < span; t += period) ctx.fillRect(-span, t, span * 2, width);
  ctx.restore();
}

/** Card front. Texture size follows CARD.texturePxPerCm × dpr. */
export function drawCardFront(card: Card, fonts: Fonts, dpr = 1): HTMLCanvasElement {
  const w = CARD.width * CARD.texturePxPerCm * dpr;
  const h = CARD.height * CARD.texturePxPerCm * dpr;
  const [c, ctx] = canvas(w, h);
  ctx.scale(w / DW, h / DH);
  rrect(ctx, 0, 0, DW, DH, DR);
  ctx.clip();
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, DW, DH);
  const layout = layoutOf(card);
  const a = artRect(card);

  if (layout === "common") {
    cutout(ctx, a);
    ctx.strokeStyle = "rgba(39,42,41,0.08)";
    ctx.lineWidth = 1;
    rrect(ctx, a.x + 0.5, a.y + 0.5, a.w - 1, a.h - 1, a.r);
    ctx.stroke();
    headerRow(ctx, fonts, card, 36, 36, 468);
    text(ctx, card.subject, 36, 504, {
      font: mono(fonts, 19, 500),
      color: LABEL,
      baseline: "top",
      spacing: 0.7,
      upper: true,
    });
    frontLines(ctx, fonts, card, 36, 534, FRONT_SIZE);
    footRow(ctx, fonts, card, 36, 468, 642, HAIR);
  }

  if (layout === "uncommon") {
    // Sage-silver metallic frame: a band 6 px wide, inset 10 px from the edge.
    rrect(ctx, 10, 10, DW - 20, DH - 20, 16);
    ctx.fillStyle = diagonalGradient(ctx, 10, 10, DW - 20, DH - 20, [
      [0, "#e3e9e0"],
      [0.35, "#b7c1b5"],
      [0.55, "#eef1eb"],
      [0.8, "#c0c9be"],
      [1, "#dfe5dc"],
    ]);
    ctx.fill();
    rrect(ctx, 16, 16, DW - 32, DH - 32, 12);
    ctx.fillStyle = PAPER;
    ctx.fill();
    headerRow(ctx, fonts, card, 36, 40, 468);
    // Metallic mount around the window.
    rrect(ctx, 36, 86, 432, a.h + 10, 8);
    ctx.fillStyle = diagonalGradient(ctx, 36, 86, 432, a.h + 10, [
      [0, "#dfe6dc"],
      [0.4, "#b8c2b6"],
      [0.6, "#e6ebe3"],
      [1, "#c3ccc0"],
    ]);
    ctx.fill();
    cutout(ctx, a);
    // Subject in a tagged box.
    ctx.font = mono(fonts, 17, 500);
    ctx.letterSpacing = "0.7px";
    const tw = ctx.measureText(card.subject.toUpperCase()).width;
    ctx.letterSpacing = "0px";
    ctx.strokeStyle = SAGE_RULE;
    ctx.lineWidth = 1;
    rrect(ctx, 36.5, 511.5, tw + 20, 31, 3);
    ctx.stroke();
    text(ctx, card.subject, 46, 527, {
      font: mono(fonts, 17, 500),
      color: INK,
      baseline: "middle",
      spacing: 0.7,
      upper: true,
    });
    frontLines(ctx, fonts, card, 36, 551, FRONT_SIZE);
    footRow(ctx, fonts, card, 36, 468, 642, SAGE_RULE);
  }

  if (layout === "rare") {
    cutout(ctx, a);
    stripes(ctx, a, 135, 9, 2, "rgba(255,255,255,0.11)");
    // Floating title plate over the art.
    rrect(ctx, 24, 24, 456, 54, 8);
    ctx.fillStyle = "rgba(247,248,243,0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    headerRow(ctx, fonts, card, 40, 38, 464);
    // Prismatic rule between art and paper.
    const pg = ctx.createLinearGradient(0, 0, DW, 0);
    [
      [0, "#c9d7ff"],
      [0.25, "#ffd6ea"],
      [0.5, "#fff1c8"],
      [0.75, "#c9f0e2"],
      [1, "#c9d7ff"],
    ].forEach(([o, col]) => pg.addColorStop(o as number, col as string));
    ctx.fillStyle = pg;
    ctx.fillRect(0, a.h, DW, 3);
    text(ctx, card.subject, 36, a.h + 20, {
      font: mono(fonts, 19, 500),
      color: LABEL,
      baseline: "top",
      spacing: 0.7,
      upper: true,
    });
    frontLines(ctx, fonts, card, 36, a.h + 52, FRONT_SIZE);
    footRow(ctx, fonts, card, 36, 468, 646, HAIR);
  }

  if (layout === "extended" || layout === "full") {
    const full = layout === "full";
    cutout(ctx, a);
    if (full) {
      // Platinum-champagne edge: a 6 px metallic band between two fine
      // champagne hairlines. The bevel and its highlights come from the
      // finish masks; here it is only ink.
      ctx.save();
      rrect(ctx, 8, 8, DW - 16, DH - 16, 18);
      ctx.clip();
      ctx.fillStyle = diagonalGradient(ctx, 8, 8, DW - 16, DH - 16, [
        [0, "#f1e9d0"],
        [0.3, "#cbbd90"],
        [0.5, "#f7f1de"],
        [0.72, "#bfae7c"],
        [1, "#e9dfbf"],
      ]);
      ctx.fillRect(0, 0, DW, DH);
      ctx.restore();
      cutout(ctx, { x: 14, y: 14, w: DW - 28, h: DH - 28, r: 12 });
      ctx.strokeStyle = "rgba(168,149,92,0.55)";
      ctx.lineWidth = 1;
      rrect(ctx, 7.5, 7.5, DW - 15, DH - 15, 18.5);
      ctx.stroke();
      rrect(ctx, 14.5, 14.5, DW - 29, DH - 29, 11.5);
      ctx.stroke();
    } else {
      stripes(ctx, a, 0, 4, 1, "rgba(255,255,255,0.12)");
    }
    const pad = full ? 28 : 24;
    // The Special Rare's plates are solid paper: the type never sits under foil.
    const plate = full ? PAPER : "rgba(247,248,243,0.96)";
    const edge = full ? CHAMP : "rgba(39,42,41,0.06)";
    // Header plate
    rrect(ctx, pad, pad, DW - pad * 2, 54, 8);
    ctx.fillStyle = full ? PAPER : "rgba(247,248,243,0.94)";
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    rrect(ctx, pad + 0.5, pad + 0.5, DW - pad * 2 - 1, 53, 8);
    ctx.stroke();
    if (full) {
      ctx.strokeStyle = "rgba(168,149,92,0.22)";
      rrect(ctx, pad + 3.5, pad + 3.5, DW - pad * 2 - 7, 47, 6);
      ctx.stroke();
    }
    headerRow(
      ctx,
      fonts,
      card,
      pad + 16,
      pad + 14,
      DW - pad - 16,
      full ? CHAMP_INK : INK,
      full ? "#fbf7ea" : PAPER,
    );
    // Text plate at the bottom
    const ph = PLATE_H;
    const py = DH - pad - ph;
    rrect(ctx, pad, py, DW - pad * 2, ph, 8);
    ctx.fillStyle = plate;
    ctx.fill();
    ctx.strokeStyle = edge;
    rrect(ctx, pad + 0.5, py + 0.5, DW - pad * 2 - 1, ph - 1, 8);
    ctx.stroke();
    if (full) {
      ctx.strokeStyle = "rgba(168,149,92,0.22)";
      rrect(ctx, pad + 3.5, py + 3.5, DW - pad * 2 - 7, ph - 7, 6);
      ctx.stroke();
    }
    const tx = pad + 20;
    text(ctx, card.subject, tx, py + 14, {
      font: mono(fonts, 19, 500),
      color: LABEL,
      baseline: "top",
      spacing: 0.7,
      upper: true,
    });
    frontLines(ctx, fonts, card, tx, py + 44, FRONT_SIZE);
    footRow(
      ctx,
      fonts,
      card,
      tx,
      DW - pad - 20,
      py + 123,
      full ? CHAMP : HAIR,
      full ? CHAMP_INK : INK,
    );
  }
  edgeLine(ctx, 0.16, 1.5);
  return c;
}

/** White where the art shows, in card UV space; the art plane's alpha map. */
export function drawArtMask(card: Card): HTMLCanvasElement {
  const [c, ctx] = canvas(DW, DH);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, DW, DH);
  const a = artRect(card);
  ctx.fillStyle = "#fff";
  rrect(ctx, a.x, a.y, a.w, a.h, a.r);
  ctx.fill();
  edgeLine(ctx, 0.16, 1.5);
  return c;
}

/** Where the printed calendar sits on a reverse, as fractions of the card (x right, y down from the top-left). */
export interface CalendarLayout {
  x: number;
  y: number;
  cell: number;
  cellY: number;
  gap: number;
  gapY: number;
  cols: number;
  rows: number;
}
/** Filled in by drawCardBack for cards that print a calendar, keyed "<card>:<range>". */
export const calendarLayouts = new Map<string, CalendarLayout>();

/** The cell under a texture UV (v up), or null outside the grid or in a gap. */
export function calendarCellAt(
  layout: CalendarLayout,
  u: number,
  v: number,
): { week: number; day: number } | null {
  const x = u - layout.x;
  const y = 1 - v - layout.y;
  if (x < 0 || y < 0) return null;
  const px = layout.cell + layout.gap;
  const py = layout.cellY + layout.gapY;
  const week = Math.floor(x / px);
  const day = Math.floor(y / py);
  if (week >= layout.cols || day >= layout.rows) return null;
  // Gaps count as the nearer cell so the pointer never falls through the grid.
  return { week, day };
}

/** Centre of a cell in texture UV (v up). */
export function calendarCellCentre(layout: CalendarLayout, week: number, day: number) {
  const u = layout.x + week * (layout.cell + layout.gap) + layout.cell / 2;
  const v = 1 - (layout.y + day * (layout.cellY + layout.gapY) + layout.cellY / 2);
  return { u, v };
}

/** Word-wrap in the current font to `maxWidth`, returning the lines. */
function wrapLines(ctx: CanvasRenderingContext2D, str: string, maxWidth: number): string[] {
  return wrap(ctx, str, maxWidth);
}

/** Where a reverse's printed action lies, as fractions of the card (x right, y down from the top-left). */
export const actionPlates = new Map<string, { x: number; y: number; w: number; h: number }>();

/** A row that is a link: where it lies, as fractions of the card, and where it goes. */
export interface RowLink {
  x: number;
  y: number;
  w: number;
  h: number;
  href: string;
}
/** Filled in by drawCardBack, by card. */
export const rowLinks = new Map<string, RowLink[]>();

/** The row link under a texture UV (v up), with a little slack around it; null off every one. */
export function rowLinkAt(cardId: string, u: number, v: number, slack = 0.012): RowLink | null {
  const y = 1 - v;
  return (
    rowLinks
      .get(cardId)
      ?.find(
        (r) => u > r.x - slack && u < r.x + r.w + slack && y > r.y - slack && y < r.y + r.h + slack,
      ) ?? null
  );
}

/** How far each scene runs past the card's foot, in design px. */
const SCENE_BLEED: Partial<Record<Card["id"], number>> = { learning: 14, github: 22 };

/**
 * The scene on a reverse's lower half: the front's own art reprinted in one
 * ink, with his hoodie's yellow, breaking up into paper at the top; then the
 * action's paper plate over it. Drawn when the print has loaded, into a
 * reverse that may already be on a card: the canvas keeps the scale and the
 * rounded clip drawCardBack gave it.
 */
export function drawBackScene(
  c: HTMLCanvasElement,
  card: Card,
  fonts: Fonts,
  scene: HTMLImageElement | null,
): void {
  const ctx = c.getContext("2d");
  if (!ctx) return;
  if (scene) {
    const h = (DW * scene.naturalHeight) / scene.naturalWidth;
    const y = DH - h + (SCENE_BLEED[card.id] ?? 0);
    ctx.drawImage(scene, 0, y, DW, h);
  }
  if (!card.primaryAction) return;
  const font = sans(fonts, 17, 500);
  ctx.font = font;
  const w = ctx.measureText(card.primaryAction.label).width + 30;
  const x = 28;
  const y = DH - 28 - 40;
  ctx.fillStyle = PAPER;
  rrect(ctx, x, y, w, 40, 8);
  ctx.fill();
  text(ctx, card.primaryAction.label, x + 15, y + 21, { font, color: INK, baseline: "middle" });
  actionPlates.set(card.id, { x: x / DW, y: y / DH, w: w / DW, h: 40 / DH });
}

/**
 * Card reverse: the mark and the number, a heading, a few plain sentences or
 * rows (the On GitHub card adds its calendar, Interests leaves its lower part
 * to the game), and a scene below (drawBackScene). No frames or rules: they
 * carried nothing (2026-11-30). `blank` keeps only the paper: the clean sheet
 * that flies into the camera when a card unfolds into a page.
 */
export function drawCardBack(
  card: Card,
  fonts: Fonts,
  dpr = 1,
  blank = false,
  github: GithubSnapshot | null = null,
  range: 0 | 1 = 0,
): HTMLCanvasElement {
  const w = CARD.width * CARD.texturePxPerCm * dpr;
  const h = CARD.height * CARD.texturePxPerCm * dpr;
  const [c, ctx] = canvas(w, h);
  ctx.scale(w / DW, h / DH);
  rrect(ctx, 0, 0, DW, DH, DR);
  ctx.clip();
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, DW, DH);
  // The card's own edge: a hairline the white stage cannot swallow; firmer on the reverse.
  edgeLine(ctx, 0.24, 2);
  if (blank) return c;

  const x0 = 40;
  const x1 = DW - 40;
  const inner = x1 - x0;
  // Header: mark and name, collector number and rarity.
  drawMark(ctx, x0, 38, 52, fonts.sans);
  text(ctx, pack.name, x0 + 68, 64, {
    font: mono(fonts, 13, 500),
    color: INK,
    baseline: "middle",
    spacing: 1.2,
    upper: true,
  });
  text(ctx, collectorString(card), x1, 48, {
    font: mono(fonts, 13, 500),
    color: INK,
    align: "right",
    baseline: "top",
    spacing: 1.2,
  });
  const rw = text(ctx, rarityLabel[card.rarity], x1, 67, {
    font: mono(fonts, 13, 500),
    color: LABEL,
    align: "right",
    baseline: "top",
    spacing: 1.2,
    upper: true,
  });
  text(ctx, rarityMark[card.rarity], x1 - rw - 8, 67, {
    font: mono(fonts, 12),
    color: INK,
    align: "right",
    baseline: "top",
  });
  // Heading and body. The body is large for a reverse: a phone shows this
  // card at about two thirds of a css px a unit.
  let y = 126;
  for (const line of wrapLines(withFont(ctx, sans(fonts, 30, 500)), card.reverseHeading, inner)) {
    text(ctx, line, x0, y + 1, {
      font: sans(fonts, 30, 500),
      color: INK,
      baseline: "top",
      spacing: -0.4,
    });
    y += 36;
  }
  y += 12;
  for (const [pi, para] of card.reverseBody.entries()) {
    if (pi > 0) y += 10;
    for (const line of wrapLines(withFont(ctx, sans(fonts, 18)), para, inner)) {
      text(ctx, line, x0, y + 4, { font: sans(fonts, 18), color: INK, baseline: "top" });
      y += 26;
    }
  }
  if (card.id === "github" && github) y = drawCalendar(ctx, fonts, card, github, range, x0, x1, y);
  if (card.reverseRows) drawRows(ctx, fonts, card.id, card.reverseRows, x0, x1, y);
  return c;
}

/** Sets the font for measuring, and hands the context on. */
function withFont(ctx: CanvasRenderingContext2D, font: string): CanvasRenderingContext2D {
  ctx.font = font;
  return ctx;
}

/** Facts as rows: the name, its date or tag on the right, a line below. A link's name is underlined and arrowed. */
function drawRows(
  ctx: CanvasRenderingContext2D,
  fonts: Fonts,
  cardId: string,
  rows: readonly ReverseRow[],
  x0: number,
  x1: number,
  top: number,
): void {
  let y = top;
  const links: RowLink[] = [];
  for (const row of rows) {
    const rowTop = y;
    let w = text(ctx, row.title, x0, y + 2, {
      font: sans(fonts, 18, 500),
      color: INK,
      baseline: "top",
    });
    text(ctx, row.note, x1, y + 6, {
      font: mono(fonts, 12),
      color: LABEL,
      align: "right",
      baseline: "top",
      spacing: 1,
      upper: true,
    });
    if (row.href) {
      ctx.fillStyle = "rgba(39,42,41,0.45)";
      ctx.fillRect(x0, y + 23, w, 1);
      w +=
        5 +
        text(ctx, "↗", x0 + w + 5, y + 4, {
          font: sans(fonts, 14),
          color: LABEL,
          baseline: "top",
        });
      y += 2;
    }
    y += 25;
    for (const line of row.text
      ? wrapLines(withFont(ctx, sans(fonts, 16)), row.text, x1 - x0)
      : []) {
      w = Math.max(
        w,
        text(ctx, line, x0, y + 2, { font: sans(fonts, 16), color: LABEL, baseline: "top" }),
      );
      y += 22;
    }
    if (row.href)
      links.push({ x: x0 / DW, y: rowTop / DH, w: w / DW, h: (y - rowTop) / DH, href: row.href });
    y += row.text ? 15 : 8;
  }
  rowLinks.set(cardId, links);
}

/**
 * Half a year of contributions at a readable cell size, with month names
 * above, the total, the legend and the range below. Returns where the next
 * line may start.
 */
function drawCalendar(
  ctx: CanvasRenderingContext2D,
  fonts: Fonts,
  card: Card,
  github: GithubSnapshot,
  range: 0 | 1,
  x0: number,
  x1: number,
  top: number,
): number {
  let y = top;
  const inner = x1 - x0;
  const { offset, count } = rangeWeeks(github, range);
  const gap = 2;
  const cell = (inner - gap * (count - 1)) / count;
  const step = cell + gap;
  let lastLabelX = -Infinity;
  for (const { week, label } of monthLabels(github, range)) {
    const lx = x0 + week * step;
    if (lx - lastLabelX < 34) continue;
    text(ctx, label, lx, y, {
      font: mono(fonts, 11),
      color: LABEL,
      baseline: "top",
      spacing: 1,
      upper: true,
    });
    lastLabelX = lx;
  }
  y += 16;
  // Remember where the cells are (card UV space) so the live card can hit-test them.
  calendarLayouts.set(`${card.id}:${range}`, {
    x: x0 / DW,
    y: y / DH,
    cell: cell / DW,
    cellY: cell / DH,
    gap: gap / DW,
    gapY: gap / DH,
    cols: count,
    rows: 7,
  });
  for (let cx = 0; cx < count; cx++) {
    const week = github.weeks[offset + cx] ?? [];
    week.forEach((level, ry) => {
      ctx.fillStyle = CALENDAR_INK[Math.max(0, Math.min(4, level))];
      ctx.beginPath();
      ctx.roundRect(x0 + cx * step, y + ry * step, cell, cell, cell * 0.22);
      ctx.fill();
    });
  }
  y += 7 * step + 8;
  text(ctx, `${github.total} contributions in the last year`, x0, y, {
    font: mono(fonts, 11),
    color: LABEL,
    baseline: "top",
    spacing: 1.2,
    upper: true,
  });
  // Legend, right-aligned: less ▢▢▢▢▢ more.
  const sw = 9;
  let lx = x1;
  const moreW = text(ctx, "more", lx, y, {
    font: mono(fonts, 11),
    color: LABEL,
    align: "right",
    baseline: "top",
    spacing: 1,
    upper: true,
  });
  lx -= moreW + 6;
  for (let l = 4; l >= 0; l--) {
    lx -= sw;
    ctx.fillStyle = CALENDAR_INK[l];
    ctx.beginPath();
    ctx.roundRect(lx, y + 1, sw, sw, 2);
    ctx.fill();
    lx -= 2;
  }
  text(ctx, "less", lx - 4, y, {
    font: mono(fonts, 11),
    color: LABEL,
    align: "right",
    baseline: "top",
    spacing: 1,
    upper: true,
  });
  y += 15;
  text(ctx, rangeLabel(github, range), x0, y, {
    font: mono(fonts, 11),
    color: INK,
    baseline: "top",
    spacing: 1.2,
    upper: true,
  });
  return y + 30;
}

/* ------------------------------------------------------------- the pairs game */

/** One cell of the tiles' atlas, in px: a card's proportions. */
export const PAIR_CELL = { w: 252, h: 352, cols: 4, rows: 2 };
/** The tiles' shared back follows the pictures in the atlas. */
export const PAIR_BACK = PAIR_KINDS;
/** Each picture's crop, as fractions of its source: the part that reads at 60 px. */
const PAIR_CROPS = [
  { x: 0.2, y: 0.2, w: 0.6 },
  { x: 0.38, y: 0.08, w: 0.6 },
  { x: 0.02, y: 0.24, w: 0.56 },
  { x: 0.42, y: 0.16, w: 0.56 },
  { x: 0.4, y: 0.17, w: 0.56 },
  { x: 0.1, y: 0.14, w: 0.8 },
];
/** Where the mark sits on a tile's back, px of its cell. */
const TILE_MARK = { size: 150, x: PAIR_CELL.w / 2 - 75, y: PAIR_CELL.h / 2 - 66 };
/** The back's graphite stock and the silver pressed into it. */
const TILE_STOCK = "#313233";
const TILE_SILVER = "#f0f1f2";

/** Draws into one cell of the atlas, clipped to it. */
function inCell(ctx: CanvasRenderingContext2D, k: number, draw: () => void): void {
  const { w, h, cols } = PAIR_CELL;
  ctx.save();
  ctx.translate((k % cols) * w, Math.floor(k / cols) * h);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  draw();
  ctx.restore();
}

/**
 * The tiles' pictures, the five cards' art and the pack's front, each to the
 * card's edge with a hairline the paper cannot swallow; then the shared back,
 * plain stock with the mark in silver.
 */
export function drawPairsAtlas(
  sources: readonly (HTMLImageElement | HTMLCanvasElement | null)[],
  fonts: Fonts,
): HTMLCanvasElement {
  const { w, h, cols, rows } = PAIR_CELL;
  const [c, ctx] = canvas(w * cols, h * rows);
  sources.forEach((img, kind) =>
    inCell(ctx, kind, () => {
      ctx.fillStyle = "#c9cdc6";
      ctx.fillRect(0, 0, w, h);
      if (img) {
        const crop = PAIR_CROPS[kind];
        const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
        const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
        const sw = iw * crop.w;
        const sh = (sw * h) / w;
        ctx.drawImage(img, iw * crop.x, Math.min(ih * crop.y, ih - sh), sw, sh, 0, 0, w, h);
      }
      ctx.strokeStyle = "rgba(39,42,41,0.3)";
      ctx.lineWidth = 3;
      rrect(ctx, 1.5, 1.5, w - 3, h - 3, 18);
      ctx.stroke();
    }),
  );
  inCell(ctx, PAIR_BACK, () => {
    ctx.fillStyle = TILE_STOCK;
    ctx.fillRect(0, 0, w, h);
    // The cut edge, a shade lighter, so gathered cards never merge.
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 3;
    rrect(ctx, 1.5, 1.5, w - 3, h - 3, 18);
    ctx.stroke();
    drawMark(ctx, TILE_MARK.x, TILE_MARK.y, TILE_MARK.size, fonts.sans, TILE_SILVER, TILE_STOCK);
  });
  return c;
}

/**
 * The back's surface, for three maps at once: height (R), a fine paper tooth
 * with the mark pressed in; roughness (G); metalness (B), the mark alone.
 */
export function drawPairsSurface(fonts: Fonts): HTMLCanvasElement {
  const { w, h, cols, rows } = PAIR_CELL;
  const [c, ctx] = canvas(w * cols, h * rows);
  ctx.fillStyle = "rgb(150,190,0)";
  ctx.fillRect(0, 0, c.width, c.height);
  inCell(ctx, PAIR_BACK, () =>
    drawMark(
      ctx,
      TILE_MARK.x,
      TILE_MARK.y,
      TILE_MARK.size,
      fonts.sans,
      "rgb(96,84,150)",
      "rgb(150,190,0)",
    ),
  );
  const x0 = (PAIR_BACK % cols) * w;
  const y0 = Math.floor(PAIR_BACK / cols) * h;
  const img = ctx.getImageData(x0, y0, w, h);
  let seed = 11;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    if (img.data[i + 2] < 30) img.data[i] += Math.round((seed / 2147483647 - 0.5) * 34);
  }
  ctx.putImageData(img, x0, y0);
  return c;
}

/** The soft shadow under a tile, white on black (an alpha map reads the colour): its material gives it the ink. */
export function drawTileShadow(): HTMLCanvasElement {
  const [c, ctx] = canvas(192, 256);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 192, 256);
  ctx.shadowColor = "#ffffff";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetX = 400;
  ctx.fillStyle = "#ffffff";
  rrect(ctx, 36 - 400, 36, 120, 184, 14);
  ctx.fill();
  return c;
}

/** Seeded pixel field for the pouch (design: seed 7, LCG, 28 px grid, 20 × 25 cells). */
interface Pixel {
  x: number;
  y: number;
  s: number;
}
function pouchPixels(): Pixel[] {
  const out: Pixel[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let r = 0; r < 25; r++)
    for (let c = 0; c < 20; c++) {
      const y = r * 28 - 6;
      const x = c * 28;
      const t = Math.min(1, Math.max(0, (y - 170 + 18 * Math.sin(x / 70)) / 440));
      const density = t * t * (3 - 2 * t);
      rnd(); // A draw the approved field was seeded with; skipping it would move every cell.
      if (rnd() < density * 0.9) out.push({ x, y, s: 28 });
      else if (rnd() < density * 0.8)
        out.push({ x: x + (rnd() < 0.5 ? 0 : 14), y: y + (rnd() < 0.5 ? 0 : 14), s: 14 });
    }
  return out;
}

/** Design units for the pouch: 560 × 800. */
const PW = 560;
const PH = 800;
const CRIMP_ZIG = 12;
const CRIMP_BAND = 44;
const CRIMP = CRIMP_ZIG + CRIMP_BAND; // 56
const STRIP = 40;
/** The tear line, across the strip. */
const TEAR_Y = CRIMP + STRIP / 2;

/**
 * A finish on the film: printed ink, varnish or foil. Every element of the
 * print is painted once per map with its finish, so colour, height,
 * roughness, metalness and the holographic film always line up.
 */
interface Finish {
  color: string;
  rough: number;
  metal: number;
  /** Holographic thin-film strength and thickness, 0..1. */
  irid?: number;
  thick?: number;
  /** Height, 0.5 = flat. */
  bump?: number;
  /** 1 where a cover panel shows its card's live art (the film map's blue channel). */
  window?: number;
}

/**
 * One card's art on the front's cover: a glossy panel on the matte film.
 * Design units (560 × 800, y down): the panel's centre, size, corner radius
 * and turn (radians, clockwise on the print).
 */
export interface CoverPanel {
  /** Index into `cards`. */
  card: number;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  rot: number;
  /**
   * How the art sits in the panel when only part of the panel shows: a zoom
   * past the cover fit, and the art's point (fractions from its top-left)
   * that lands on a point of the panel. Without it the art is centred.
   */
  focus?: { zoom: number; art: [number, number]; at: [number, number] };
}

/** The part of an art frame a panel shows: fractions of the frame, from its top-left. */
export function coverCrop(p: CoverPanel, artW: number, artH: number) {
  const va = artW / artH;
  const wa = p.w / p.h;
  const zoom = p.focus?.zoom ?? 1;
  const fx = (wa > va ? 1 : wa / va) / zoom;
  const fy = (wa > va ? va / wa : 1) / zoom;
  const [ax, ay] = p.focus?.art ?? [0.5, 0.5];
  const [px, py] = p.focus?.at ?? [0.5, 0.5];
  const ox = Math.min(1 - fx, Math.max(0, ax - px * fx));
  const oy = Math.min(1 - fy, Math.max(0, ay - py * fy));
  return { fx, fy, ox, oy };
}

export interface Cover {
  /** Back to front. The pouch material plays each card's loop inside its panel. */
  panels: CoverPanel[];
  /** A rarity chip on each panel's top corner, the index of a hand of cards. */
  chips: boolean;
  /** An ink edge around each panel, parting it from the one behind. */
  edges: boolean;
  /** Where the holographic seal is stuck. */
  seal: { x: number; y: number };
}

/** A card in the fan: centre and turn from a pivot under the hand, scaled to the cover area. */
const fanned = (
  card: number,
  x: number,
  y: number,
  rot: number,
  focus?: CoverPanel["focus"],
): CoverPanel => ({
  card,
  x,
  y,
  w: 168,
  h: 211,
  r: 8,
  rot,
  focus,
});

/**
 * The cover: the five cards fanned in his hand, as the front print draws
 * them, in their order from left to right, the middle one in front and a
 * little higher, so no corner of the cards behind shows over its top edge.
 * Each side card only shows a strip (its left side on the left, its right
 * side on the right), so its art is zoomed and anchored to put the card's
 * subject in that strip. The print is drawn for this fan alone: any other
 * layout would lay windows over the illustration.
 */
export const pouchCover: Cover & { name: string } = {
  name: "fan",
  panels: [
    fanned(0, 182.8, 332.6, -0.3142, { zoom: 1.35, art: [0.42, 0.5], at: [0.22, 0.5] }),
    fanned(4, 377.2, 332.6, 0.3142, { zoom: 1.5, art: [0.55, 0.4], at: [0.8, 0.42] }),
    fanned(1, 231.3, 320.9, -0.1571, { zoom: 1.3, art: [0.3, 0.72], at: [0.18, 0.7] }),
    fanned(3, 328.7, 320.9, 0.1571, { zoom: 1.35, art: [0.66, 0.45], at: [0.84, 0.48] }),
    fanned(2, 280, 305, 0),
  ],
  // No rarity chips: the cards carry their rarity in ink, not badges.
  chips: false,
  edges: true,
  seal: { x: 356, y: 418 },
};

/**
 * The film: the site's ink as a soft-touch matte film, with paper type
 * (Pedro chose ink over paper, which faded into the page at some angles).
 * Non-metallic inks print a little darker than they read: the scene's
 * ambient is tuned for the paper cards and lifts them.
 */
const FILM = {
  body: "#222624",
  type: "#e9ece5",
  muted: "#8f978f",
  hair: "#454c47",
  ribs: ["#1d211f", "#282c2a"],
} as const;

/** Champagne foil, stamped and embossed: the one precious metal on the pack. */
const CHAMPAGNE: Finish = { color: "#d6c391", rough: 0.3, metal: 1, bump: 0.66 };
/** The authenticity seal: a holographic sticker. */
const HOLO: Finish = { color: "#eef1ec", rough: 0.2, metal: 0.85, irid: 1, thick: 0.5, bump: 0.6 };

export interface PouchPrint {
  /** Colour (sRGB). */
  map: HTMLCanvasElement;
  /** Height in R, roughness in G, metalness in B: one texture for three.js's bump, roughness and metalness maps. */
  surface: HTMLCanvasElement;
  /** Holographic film strength in R, thickness in G (three.js's iridescence maps); the art window's mask in B. */
  film: HTMLCanvasElement;
}

/**
 * Pouch print (front or back): a sealed edition of the cards' own layout on
 * soft-touch matte film. The front carries the header row, a window onto
 * the top card's art under a gloss laminate, the name and a foot row; the
 * pixel field is a tone-on-tone spot varnish that only shows when the light
 * catches it; the mark is champagne foil, stamped and embossed; a
 * holographic seal sits on the window's corner. Nothing is painted light.
 */
/** The night's light on what he holds up to the window (the shader's tint in pouch.tsx, in sRGB). */
const MOONLIT = "rgb(214, 220, 255)";
/** The cards' paper edges in that light. */
const MOONLIT_PAPER = "#dde2ef";

export function drawPouch(
  fonts: Fonts,
  dpr = 1,
  printed = true,
  /** Each card's poster, for the front's cover; a panel stays plain without its art. */
  arts: (HTMLImageElement | null)[] = [],
  /** The front's riso print (the cards' own press): its colour replaces the drawn print. */
  print: HTMLImageElement | null = null,
  /** The part of the print that lies over the fan (the thumb holding the cards), with alpha. */
  over: HTMLImageElement | null = null,
): PouchPrint {
  const w = PACK.width * 100 * dpr;
  const h = PACK.height * 100 * dpr;
  const [map, colour] = canvas(w, h);
  const [heightC, height] = canvas(w, h);
  const [roughC, rough] = canvas(w, h);
  const [metalC, metal] = canvas(w, h);
  const [film, thin] = canvas(w, h);
  const layers = [colour, height, rough, metal, thin];
  for (const c of layers) c.scale(w / PW, h / PH);
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  const inLayer = (i: number, f: Finish): string => {
    if (i === 0) return f.color;
    if (i === 1) return `rgb(${byte(f.bump ?? 0.5)},0,0)`;
    if (i === 2) return `rgb(0,${byte(f.rough)},0)`;
    if (i === 3) return `rgb(0,0,${byte(f.metal)})`;
    return `rgb(${byte(f.irid ?? 0)},${byte(f.thick ?? 0)},${byte(f.window ?? 0)})`;
  };
  const paint = (
    f: Finish,
    draw: (c: CanvasRenderingContext2D, color: string, layer: number) => void,
  ) =>
    layers.forEach((c, i) => {
      c.save();
      draw(c, inLayer(i, f), i);
      c.restore();
    });
  const rect = (f: Finish, x: number, y: number, rw: number, rh: number) =>
    paint(f, (c, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, rw, rh);
    });
  const words = (f: Finish, str: string, x: number, y: number, st: Omit<TextStyle, "color">) =>
    paint(f, (c, color) => {
      text(c, str, x, y, { ...st, color });
    });

  const C = FILM;
  const BODY: Finish = { color: C.body, rough: 0.8, metal: 0 };
  /** Spot gloss varnish: the body's own colour, glossy and a hair raised. */
  const VARNISH: Finish = { color: C.body, rough: 0.4, metal: 0, bump: 0.53 };
  const TYPE: Finish = { color: C.type, rough: 0.62, metal: 0 };
  const MUTED: Finish = { ...TYPE, color: C.muted };
  const HAIR: Finish = { ...TYPE, color: C.hair };
  const label = (
    str: string,
    x: number,
    y: number,
    f: Finish = TYPE,
    align: CanvasTextAlign = "left",
    size = 12.5,
  ) =>
    words(f, str, x, y, {
      font: mono(fonts, size, 500),
      align,
      baseline: "middle",
      spacing: 2.4,
      upper: true,
    });
  /** The PE mark in champagne foil: outlines and letters stamped, the cards' faces left as film. */
  const foilMark = (x: number, y: number, size: number) =>
    paint(CHAMPAGNE, (c, color, i) => drawMark(c, x, y, size, fonts.sans, color, inLayer(i, BODY)));

  // Film and crimps: one matte ink, the seals pressed into fine ribs.
  rect(BODY, 0, 0, PW, PH);
  for (const y0 of [0, PH - CRIMP])
    for (let x = 0; x < PW; x += 8) {
      rect({ ...BODY, color: C.ribs[0], rough: 0.86 }, x, y0, 4, CRIMP);
      rect({ ...BODY, color: C.ribs[1], rough: 0.78 }, x + 4, y0, 4, CRIMP);
    }

  // The pixel field as spot varnish, tone on tone, densest toward the foot.
  for (const c of layers) {
    c.save();
    c.beginPath();
    c.rect(0, CRIMP, PW, PH - CRIMP * 2);
    c.clip();
  }
  if (!print)
    for (const p of pouchPixels()) rect(VARNISH, p.x + 1, CRIMP + p.y + 1, p.s - 2, p.s - 2);
  for (const c of layers) c.restore();

  const L = 46;
  const R = PW - 46;
  if (print) {
    colour.drawImage(print, 0, 0, PW, PH);
    // The scene's ambient (tuned for the paper cards) lifts ink about a third:
    // tone the print down so it renders at its press values.
    colour.save();
    colour.globalCompositeOperation = "multiply";
    colour.fillStyle = "rgb(190,190,190)";
    colour.fillRect(0, 0, PW, PH);
    colour.restore();
  }
  if (printed && !print) {
    // Tear strip: a perforation, the instruction and the direction.
    for (let x = 12; x < PW - 12; x += 7) rect(MUTED, x, TEAR_Y - 0.5, 3.5, 1);
    label("Tear here", L, TEAR_Y - 11, MUTED, "left", 10.5);
    label("→", R, TEAR_Y - 11, MUTED, "right", 10.5);

    // Header row, as on every card: the mark, the collection, the edition.
    foilMark(L - 2, 102, 34);
    label("Personal collection 01", L + 44, 119);
    label("First edition", R, 119, MUTED, "right");
  }
  if (printed) {
    // The cover: each card's art as a panel under a gloss laminate, back to
    // front; the printed poster here, the card's loop once it plays (masked
    // by the film's blue, so a chip, an edge or the seal stays on top).
    // On the riso print the cards are printed like the rest of the face: a soft sheen, no gloss.
    const LAMINATE: Finish = print
      ? { color: C.hair, rough: 0.5, metal: 0, bump: 0.5 }
      : { color: C.hair, rough: 0.14, metal: 0, bump: 0.52 };
    for (const p of pouchCover.panels) {
      const art = arts[p.card] ?? null;
      const at = (c: CanvasRenderingContext2D) => {
        c.translate(p.x, p.y);
        c.rotate(p.rot);
      };
      if (pouchCover.edges)
        paint(print ? { ...BODY, color: MOONLIT_PAPER } : BODY, (c, color) => {
          at(c);
          c.fillStyle = color;
          c.beginPath();
          c.roundRect(-p.w / 2 - 3, -p.h / 2 - 3, p.w + 6, p.h + 6, p.r + 3);
          c.fill();
        });
      paint({ ...LAMINATE, window: 1 }, (c, color, i) => {
        at(c);
        c.beginPath();
        c.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, p.r);
        c.clip();
        if (i === 0 && art) {
          // Cover-fit the art into the panel, anchored on the panel's focus.
          const crop = coverCrop(p, art.width, art.height);
          c.drawImage(
            art,
            crop.ox * art.width,
            crop.oy * art.height,
            crop.fx * art.width,
            crop.fy * art.height,
            -p.w / 2,
            -p.h / 2,
            p.w,
            p.h,
          );
          // In his moonlit hand on the riso print: a little colour out and the
          // night's blue in, as the shader does to the loops (they read as
          // daylight stickers on a night picture).
          if (print) {
            c.globalCompositeOperation = "saturation";
            c.fillStyle = "rgba(128,128,128,0.15)";
            c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            c.globalCompositeOperation = "multiply";
            c.fillStyle = MOONLIT;
            c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            c.globalCompositeOperation = "source-over";
          }
        } else {
          c.fillStyle = color;
          c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
      });
      if (pouchCover.chips) {
        // On the top corner that stays in view: a card turned right shows its right side.
        const cx = p.rot > 0 ? p.w / 2 - 29 : -p.w / 2 + 7;
        paint({ ...LAMINATE, color: print ? "#f7f8f3" : C.body }, (c, color) => {
          at(c);
          c.fillStyle = color;
          c.beginPath();
          c.roundRect(cx, -p.h / 2 + 7, 22, 18, 4);
          c.fill();
        });
        paint({ ...LAMINATE, color: print ? "#272a29" : C.type }, (c, color) => {
          at(c);
          text(c, rarityMark[cards[p.card].rarity], cx + 11, -p.h / 2 + 16.5, {
            font: mono(fonts, 10.5, 500),
            color,
            align: "center",
            baseline: "middle",
          });
        });
      }
    }
  }
  if (printed && print && over) {
    // The thumb holds the fan: its part of the print goes back over the
    // cards, toned like the rest, and the film's window mask is cleared
    // under it so the loops play behind it.
    const [tonedC, toned] = canvas(over.naturalWidth, over.naturalHeight);
    toned.drawImage(over, 0, 0);
    toned.globalCompositeOperation = "source-atop";
    toned.fillStyle = `rgba(0,0,0,${1 - 190 / 255})`;
    toned.fillRect(0, 0, tonedC.width, tonedC.height);
    colour.drawImage(tonedC, 0, 0, PW, PH);
    const [maskC, mask] = canvas(over.naturalWidth, over.naturalHeight);
    mask.drawImage(over, 0, 0);
    mask.globalCompositeOperation = "source-in";
    mask.fillStyle = "rgb(255,255,0)";
    mask.fillRect(0, 0, maskC.width, maskC.height);
    thin.save();
    thin.globalCompositeOperation = "multiply";
    thin.drawImage(maskC, 0, 0, PW, PH);
    thin.restore();
  }
  if (printed && !print) {
    // The name and the role, then a hairline and the foot row.
    words(TYPE, "Pedro Ernesto", L - 2, 552, {
      font: sans(fonts, 50, 500),
      baseline: "top",
      spacing: -1.6,
    });
    label(pack.tagline, L, 628, MUTED, "left", 12.5);
    rect(HAIR, L, 662, R - L, 1);
    label("● ◆ ★ ✦ ❖", L, 692, TYPE, "left", 12);
    label("Five cards", L + 124, 692, MUTED);
    label("Brazil", R, 692, MUTED, "right", 12);

    // The holographic seal, stuck over a panel's corner.
    seal(pouchCover.seal.x, pouchCover.seal.y, 30);
  } else if (!printed && !print) {
    // Back: the fin seam, the contents, how to open it, where it is from.
    const sx = PW / 2 - 15;
    for (let y = CRIMP; y < PH - CRIMP; y += 8) {
      rect({ ...BODY, color: C.ribs[0], rough: 0.86 }, sx, y, 30, 4);
      rect({ ...BODY, color: C.ribs[1], rough: 0.78 }, sx, y + 4, 30, 4);
    }
    const colW = sx - 24 - L;
    const rx = sx + 30 + 24;
    foilMark(L - 2, CRIMP + 34, 34);
    label("Contents", L, CRIMP + 108, MUTED);
    let ly = CRIMP + 128;
    rect(HAIR, L, ly, colW, 1);
    const glyphs = ["●", "◆", "★", "✦", "❖"];
    cards.forEach((card, i) => {
      words(TYPE, `0${i + 1}  ${card.title}`, L, ly + 18, {
        font: mono(fonts, 12.5, 500),
        baseline: "middle",
        spacing: 0.4,
      });
      words(MUTED, glyphs[i], L + colW, ly + 18, {
        font: mono(fonts, 12.5),
        align: "right",
        baseline: "middle",
      });
      ly += 36;
      rect(HAIR, L, ly, colW, 1);
    });
    ["● Common · ◆ Uncommon", "★ Rare · ✦ Ultra rare", "❖ Special rare"].forEach((line, i) =>
      label(line, L, PH - CRIMP - 88 + i * 18, MUTED, "left", 10.5),
    );
    label("Personal collection", rx, CRIMP + 44);
    label("01 · First edition", rx, CRIMP + 62, MUTED);
    colour.font = sans(fonts, 17);
    wrap(
      colour,
      "Open along the top. Pick a card up, turn it over, read it. Each card carries at most one link.",
      R - rx,
    ).forEach((line, i) =>
      words(TYPE, line, rx, CRIMP + 108 + i * 25, { font: sans(fonts, 17), baseline: "top" }),
    );
    label("pedroernesto.me", rx, PH - CRIMP - 70, TYPE, "left", 11.5);
    label("Made in Brazil", rx, PH - CRIMP - 50, MUTED, "left", 11.5);
  }

  /** Holographic seal with the mark; its film thickness rings outwards. */
  function seal(cx: number, cy: number, r: number) {
    paint(HOLO, (c, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();
    });
    const rings = thin.createRadialGradient(cx, cy, 2, cx, cy, r);
    [40, 200, 90, 230, 60].forEach((g, i) => rings.addColorStop(i / 4, `rgb(255,${g},0)`));
    thin.fillStyle = rings;
    thin.beginPath();
    thin.arc(cx, cy, r, 0, Math.PI * 2);
    thin.fill();
    paint({ color: "rgba(39,42,41,0.45)", rough: 0.6, metal: 0 }, (c, color) => {
      c.strokeStyle = color;
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.stroke();
    });
    paint({ color: "#232725", rough: 0.6, metal: 0 }, (c, color, i) =>
      drawMark(c, cx - r * 0.42, cy - r * 0.42, r * 0.84, fonts.sans, color, inLayer(i, HOLO)),
    );
  }

  // Film crinkle in the height channel only (overlay keeps the empty G and B at zero).
  height.save();
  height.setTransform(1, 0, 0, 1, 0, 0);
  height.globalCompositeOperation = "overlay";
  height.globalAlpha = 0.7;
  height.drawImage(crinkle(), 0, 0, w, h);
  height.restore();

  // Height, roughness and metalness into one texture's three channels.
  const [surface, sctx] = canvas(w, h);
  sctx.drawImage(heightC, 0, 0);
  sctx.globalCompositeOperation = "lighter";
  sctx.drawImage(roughC, 0, 0);
  sctx.drawImage(metalC, 0, 0);
  return { map, surface, film };
}

/**
 * The film's outline: white film, black where the crimp teeth are cut, top
 * and bottom. Shared by both sheets, the lid and the inside (three.js reads
 * an alpha map's green channel). Design resolution is enough for the teeth.
 */
export function pouchAlpha(): HTMLCanvasElement {
  const [c, ctx] = canvas(PACK.width * 100, PACK.height * 100);
  ctx.scale((PACK.width * 100) / PW, (PACK.height * 100) / PH);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, PW, PH);
  for (const [y0, down] of [
    [0, false],
    [PH - CRIMP_ZIG, true],
  ] as [number, boolean][]) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, y0, PW, CRIMP_ZIG);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    for (let x = 0; x < PW; x += 14) {
      const tip = down ? y0 + CRIMP_ZIG : y0;
      const base = down ? y0 : y0 + CRIMP_ZIG;
      ctx.moveTo(x, base);
      ctx.lineTo(x + 7, tip);
      ctx.lineTo(x + 14, base);
    }
    ctx.closePath();
    ctx.fill();
  }
  // Tear notches: small V cuts at both ends of the tear line.
  ctx.fillStyle = "#000";
  for (const [x0, dir] of [
    [0, 1],
    [PW, -1],
  ] as [number, number][]) {
    ctx.beginPath();
    ctx.moveTo(x0, TEAR_Y - 5);
    ctx.lineTo(x0 + 8 * dir, TEAR_Y);
    ctx.lineTo(x0, TEAR_Y + 5);
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

let crinkleCache: HTMLCanvasElement | null = null;
/**
 * Film crinkle: three octaves of smooth value noise, stretched sideways (a
 * flow-wrapped film wrinkles along its width), as a grey height field around
 * mid-grey. Seeded and drawn once, small (the noise is smooth), then scaled.
 */
function crinkle(): HTMLCanvasElement {
  if (crinkleCache) return crinkleCache;
  const w = 350;
  const h = 500;
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const acc = new Float32Array(w * h);
  for (const o of [
    { cell: w / 9, stretch: 2.6, amp: 0.5 },
    { cell: w / 26, stretch: 1.9, amp: 0.32 },
    { cell: w / 70, stretch: 1.3, amp: 0.18 },
  ]) {
    const cx = o.cell * o.stretch;
    const cy = o.cell;
    const gx = Math.ceil(w / cx) + 2;
    const gy = Math.ceil(h / cy) + 2;
    const grid = new Float32Array(gx * gy);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    for (let y = 0; y < h; y++) {
      const fy = y / cy;
      const iy = Math.floor(fy);
      const ty = (fy - iy) * (fy - iy) * (3 - 2 * (fy - iy));
      for (let x = 0; x < w; x++) {
        const fx = x / cx;
        const ix = Math.floor(fx);
        const tx = (fx - ix) * (fx - ix) * (3 - 2 * (fx - ix));
        const a = grid[iy * gx + ix];
        const b = grid[iy * gx + ix + 1];
        const d = grid[(iy + 1) * gx + ix];
        const e = grid[(iy + 1) * gx + ix + 1];
        acc[y * w + x] += o.amp * (a + (b - a) * tx + (d - a + (a - b - d + e) * tx) * ty);
      }
    }
  }
  for (let i = 0; i < acc.length; i++) {
    const v = Math.round(128 + (acc[i] - 0.5) * 52);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  crinkleCache = c;
  return c;
}

/**
 * Finish masks per rarity, drawn in the card's UV space. White = full effect.
 * metal: metallic border (uncommon, special). irid: where the foil lives.
 * rough: surface roughness (dark = glossy). bump: emboss/etch height.
 */
export interface FinishMasks {
  metal: HTMLCanvasElement;
  rough: HTMLCanvasElement;
  irid: HTMLCanvasElement;
  bump: HTMLCanvasElement | null;
  /** Thin-film thickness (red channel) for the foil laminate; null on matte cards. */
  thickness: HTMLCanvasElement | null;
  /** Where the laminate lives (its alpha), when it is not simply the art window. */
  foil: HTMLCanvasElement | null;
  /** Emboss height for the laminate: fine structure the sweep reveals. */
  emboss: HTMLCanvasElement | null;
  /** Where the front's clearcoat applies (the metallic edge alone on the Special Rare). */
  clearcoat: HTMLCanvasElement | null;
}

/**
 * How the holographic film varies across the card, as a thickness map: the
 * colour of a thin-film reflection depends on its thickness, so a pattern
 * here becomes a pattern of hues that shifts as the card tilts.
 * Rare: broad diagonal bands. Ultra: fine horizontal etch over a diagonal
 * ramp. Special: a large diagonal sweep with soft ripples.
 */
export function drawIridescenceThickness(card: Card): HTMLCanvasElement | null {
  const layout = layoutOf(card);
  if (layout === "common" || layout === "uncommon") return null;
  const [c, ctx] = canvas(DW, DH);
  const img = ctx.createImageData(DW, DH);
  const d = img.data;
  for (let y = 0; y < DH; y++) {
    for (let x = 0; x < DW; x++) {
      const dg = (x + y) / (DW + DH); // 0..1 along the diagonal
      let t: number;
      if (layout === "rare") {
        t = 0.5 + 0.5 * Math.sin(dg * Math.PI * 7);
      } else if (layout === "extended") {
        const fine = 0.5 + 0.5 * Math.sin((y / 11) * Math.PI * 2);
        t = 0.65 * dg + 0.35 * fine;
      } else {
        // Special: one smooth sweep, so the film's colour turns in broad,
        // quiet bands rather than ripples.
        t = 0.22 + 0.56 * dg;
      }
      const v = Math.round(Math.max(0, Math.min(1, t)) * 255);
      const o = (y * DW + x) * 4;
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function drawFinishMasks(card: Card): FinishMasks {
  const mk = (fill: string) => {
    const [c, ctx] = canvas(DW, DH);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, DW, DH);
    return [c, ctx] as const;
  };
  const [metal, mctx] = mk("#000");
  const [rough, rctx] = mk("#9a9a9a"); // paper ≈ 0.6
  const [irid, ictx] = mk("#000");
  let bump: HTMLCanvasElement | null = null;
  const a = artRect(card);
  let foil: HTMLCanvasElement | null = null;
  let emboss: HTMLCanvasElement | null = null;
  let clearcoat: HTMLCanvasElement | null = null;
  /** A band between two rounded rects; with `ctx` null, on a fresh black canvas. */
  const ring = (
    ctx: CanvasRenderingContext2D | null,
    color: string,
    outer: [number, number, number, number, number],
    inner: [number, number, number, number, number],
  ): HTMLCanvasElement => {
    const [own, c] = ctx ? [null, ctx] : mk("#000");
    c.save();
    c.fillStyle = color;
    rrect(c, ...outer);
    c.fill();
    c.globalCompositeOperation = "destination-out";
    rrect(c, ...inner);
    c.fill();
    c.restore();
    if (own) {
      // destination-out left the band on transparent; flatten onto black.
      const [flat, fctx] = canvas(DW, DH);
      fctx.fillStyle = "#000";
      fctx.fillRect(0, 0, DW, DH);
      fctx.drawImage(own, 0, 0);
      return flat;
    }
    return metal;
  };
  const plates = (ctx: CanvasRenderingContext2D, pad: number, color: string) => {
    ctx.fillStyle = color;
    rrect(ctx, pad, pad, DW - pad * 2, 54, 8);
    ctx.fill();
    rrect(ctx, pad, DH - pad - PLATE_H, DW - pad * 2, PLATE_H, 8);
    ctx.fill();
  };
  switch (layoutOf(card)) {
    case "uncommon":
      // The metallic frame band and the window mount.
      ring(mctx, "#a0a0a0", [10, 10, DW - 20, DH - 20, 16], [16, 16, DW - 32, DH - 32, 12]);
      ring(mctx, "#a0a0a0", [36, 86, 432, a.h + 10, 8], [a.x, a.y, a.w, a.h, a.r]);
      ring(rctx, "#404040", [10, 10, DW - 20, DH - 20, 16], [16, 16, DW - 32, DH - 32, 12]);
      ring(rctx, "#404040", [36, 86, 432, a.h + 10, 8], [a.x, a.y, a.w, a.h, a.r]);
      break;
    case "rare":
      ictx.fillStyle = "#fff";
      ictx.fillRect(0, 0, DW, a.h + 3);
      rctx.fillStyle = "#3a3a3a";
      rctx.fillRect(0, 0, DW, a.h + 3);
      // The floating title plate stays quiet paper.
      ictx.fillStyle = "#222";
      rrect(ictx, 24, 24, 456, 54, 8);
      ictx.fill();
      rctx.fillStyle = "#9a9a9a";
      rrect(rctx, 24, 24, 456, 54, 8);
      rctx.fill();
      break;
    case "extended": {
      ictx.fillStyle = "#fff";
      ictx.fillRect(0, 0, DW, DH);
      rctx.fillStyle = "#4a4a4a";
      rctx.fillRect(0, 0, DW, DH);
      plates(ictx, 24, "#222");
      plates(rctx, 24, "#9a9a9a");
      const [b, bctx] = mk("#808080");
      bctx.fillStyle = "#8c8c8c";
      for (let y = 0; y < DH; y += 4) bctx.fillRect(0, y, DW, 1);
      bump = b;
      break;
    }
    case "full": {
      // The edge band: a proper metal, glossy, with a bevel in the bump.
      ring(mctx, "#d0d0d0", [8, 8, DW - 16, DH - 16, 18], [14, 14, DW - 28, DH - 28, 12]);
      ring(rctx, "#2a2a2a", [8, 8, DW - 16, DH - 16, 18], [14, 14, DW - 28, DH - 28, 12]);
      plates(rctx, 28, "#9a9a9a");
      const [b, bctx] = mk("#808080");
      bctx.lineWidth = 1;
      const profile = ["#6e6e6e", "#7c7c7c", "#8c8c8c", "#9a9a9a", "#8e8e8e", "#7a7a7a"];
      profile.forEach((v, i) => {
        bctx.strokeStyle = v;
        rrect(bctx, 8.5 + i, 8.5 + i, DW - 17 - i * 2, DH - 17 - i * 2, 18 - i);
        bctx.stroke();
      });
      // The plates stand a hair proud of the art.
      bctx.strokeStyle = "#8c8c8c";
      rrect(bctx, 28.5, 28.5, DW - 57, 53, 8);
      bctx.stroke();
      rrect(bctx, 28.5, DH - 28 - PLATE_H + 0.5, DW - 57, PLATE_H - 1, 8);
      bctx.stroke();
      bump = b;
      clearcoat = ring(null, "#fff", [8, 8, DW - 16, DH - 16, 18], [14, 14, DW - 28, DH - 28, 12]);
      foil = specialFoilMask();
      emboss = specialEmboss();
      break;
    }
    default:
      break;
  }
  return {
    metal,
    rough,
    irid,
    bump,
    thickness: drawIridescenceThickness(card),
    foil,
    emboss,
    clearcoat,
  };
}

/* ------------------------------------------------ the Special Rare's layers */

/** 0..1 position along the card's diagonal for a design-px point. */
const diag = (x: number, y: number): number => (x + y) / (DW + DH);

/** Two broad diagonal bands of full foil across otherwise quiet print. */
function foilBands(x: number, y: number): number {
  const d = diag(x, y);
  const band = (c: number, w: number) => Math.exp(-Math.pow((d - c) / w, 2) * 2);
  return Math.min(1, band(0.3, 0.09) + band(0.66, 0.11));
}

/** The laminate's alpha: full in the bands, quiet elsewhere, none on the plates. */
function specialFoilMask(): HTMLCanvasElement {
  const [c, ctx] = canvas(DW, DH);
  const img = ctx.createImageData(DW, DH);
  const d = img.data;
  for (let y = 0; y < DH; y++) {
    for (let x = 0; x < DW; x++) {
      const v = Math.round(255 * (0.3 + 0.7 * foilBands(x, y)));
      const o = (y * DW + x) * 4;
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Quiet paper on and around the plates, and under the edge band.
  ctx.fillStyle = "#000";
  rrect(ctx, 22, 22, DW - 44, 66, 10);
  ctx.fill();
  rrect(ctx, 22, DH - 28 - PLATE_H - 6, DW - 44, PLATE_H + 12, 10);
  ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = "#fff";
  rrect(ctx, 15, 15, DW - 30, DH - 30, 11);
  ctx.fill();
  ctx.restore();
  return c;
}

/**
 * Emboss for the laminate: a fine diagonal etch inside the foil bands and
 * the mark, raised, in the middle of the art. Height only; its highlights
 * come from the sweep as the card tilts.
 */
function specialEmboss(): HTMLCanvasElement {
  const [c, ctx] = canvas(DW, DH);
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, DW, DH);
  const img = ctx.getImageData(0, 0, DW, DH);
  const d = img.data;
  for (let y = 0; y < DH; y++) {
    for (let x = 0; x < DW; x++) {
      const w = foilBands(x, y);
      if (w < 0.05) continue;
      // Lines every 5 px along the other diagonal, a little deeper in the band's middle.
      const line = (((x - y) % 5) + 5) % 5 < 1.6 ? 1 : 0;
      const v = Math.round(128 + 34 * w * line);
      const o = (y * DW + x) * 4;
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
    }
  }
  ctx.putImageData(img, 0, 0);
  // The mark, embossed: a plateau whose edges catch the light.
  ctx.fillStyle = "#9c9c9c";
  ctx.strokeStyle = "#9c9c9c";
  ctx.save();
  ctx.translate(DW / 2 - 96, DH / 2 - 118);
  ctx.scale(3, 3);
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  for (const [x, y, rot, cx, cy] of [
    [31, 11, 8, 44, 30],
    [7, 15, -10, 20, 34],
  ] as const) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.translate(-cx, -cy);
    ctx.beginPath();
    ctx.roundRect(x, y, 26, 38, 4);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  return c;
}
