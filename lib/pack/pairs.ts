/**
 * Find the pairs, the game printed on the Interests reverse: twelve face-down
 * cards, the five of the pack and the pack itself, twice each. The rules and
 * where the tiles lie, nothing drawn here, so both are unit tested.
 */

/** How many different pictures there are: the five cards and the pack. */
export const PAIR_KINDS = 6;
export const PAIR_COLS = 4;
const PAIR_ROWS = 3;

export interface Pairs {
  /** The picture on each tile, row by row. */
  deck: readonly number[];
  /** Tiles turned up in this turn, at most two. */
  open: readonly number[];
  /** Tiles whose pair is found; they stay up. */
  won: readonly boolean[];
  turns: number;
}

export function dealPairs(random: () => number = Math.random): Pairs {
  const deck = Array.from({ length: PAIR_KINDS * 2 }, (_, i) => i % PAIR_KINDS);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { deck, open: [], won: deck.map(() => false), turns: 0 };
}

export const faceUp = (p: Pairs, i: number): boolean => p.won[i] || p.open.includes(i);
export const pairsDone = (p: Pairs): boolean => p.won.every(Boolean);

/** Turns a tile up. A third one closes the two that did not match first. */
export function turnTile(p: Pairs, i: number): Pairs {
  if (i < 0 || i >= p.deck.length || faceUp(p, i)) return p;
  if (p.open.length !== 1) return { ...p, open: [i] };
  const [first] = p.open;
  const turns = p.turns + 1;
  if (p.deck[first] !== p.deck[i]) return { ...p, open: [first, i], turns };
  return { ...p, open: [], won: p.won.map((w, k) => w || k === first || k === i), turns };
}

/** Two tiles that did not match go back face down. */
export const closeTiles = (p: Pairs): Pairs => (p.open.length === 2 ? { ...p, open: [] } : p);

/** Every tile face down, before a new deal. */
export const closeAll = (p: Pairs): Pairs => ({ ...p, open: [], won: p.won.map(() => false) });

/** The line beside the game's button. */
export const pairsLine = (p: Pairs): string => {
  const n = `${p.turns} turn${p.turns === 1 ? "" : "s"}`;
  return pairsDone(p) ? `All six in ${n}` : p.turns ? n : "Find the pairs";
};

/* ------------------------------------------------------------ where they lie */

/** The reverse in design units (lib/pack/textures.ts draws in the same ones). */
const CARD_W = 504;
const CARD_H = 704;
const GRID = { x: 40, y: 220, w: 424, gap: 10 };
export const TILE_W = (GRID.w - GRID.gap * (PAIR_COLS - 1)) / PAIR_COLS;
/** A card's own proportions, 63 by 88. */
export const TILE_H = (TILE_W * 88) / 63;

/** A tile's centre and size as fractions of the reverse (x right, y down). */
export function tileRect(i: number): { x: number; y: number; w: number; h: number } {
  const cx = GRID.x + (i % PAIR_COLS) * (TILE_W + GRID.gap) + TILE_W / 2;
  const cy = GRID.y + Math.floor(i / PAIR_COLS) * (TILE_H + GRID.gap) + TILE_H / 2;
  return { x: cx / CARD_W, y: cy / CARD_H, w: TILE_W / CARD_W, h: TILE_H / CARD_H };
}

/**
 * The tile under a point of the reverse (u right, v up). A gap between tiles
 * belongs to the game but to no tile, so a press there does nothing: -1. Off
 * the grid, null.
 */
export function tileAt(u: number, v: number): number | null {
  const x = u * CARD_W - GRID.x;
  const y = (1 - v) * CARD_H - GRID.y;
  const h = PAIR_ROWS * TILE_H + (PAIR_ROWS - 1) * GRID.gap;
  if (x < 0 || y < 0 || x > GRID.w || y > h) return null;
  const col = Math.floor(x / (TILE_W + GRID.gap));
  const row = Math.floor(y / (TILE_H + GRID.gap));
  if (x - col * (TILE_W + GRID.gap) > TILE_W || y - row * (TILE_H + GRID.gap) > TILE_H) return -1;
  return row * PAIR_COLS + col;
}
