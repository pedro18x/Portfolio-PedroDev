/**
 * A card is three surfaces sharing one outline: a front face, a reverse face
 * and an edge ring. UVs run 0..1 across the card so canvas textures map
 * exactly. The card's own body is a grid, so it can bend (see flex.ts); the
 * flat face is for what never bends: the hand's hit planes and the hidden
 * meshes that hold shader programs.
 */
import * as THREE from "three";
import type { Bend } from "./flex";
import { CARD, FLEX } from "./tunables";

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  s.closePath();
  return s;
}

/** Flat face geometry in the XY plane, facing +Z, UVs 0..1 across the card. */
export function cardFaceGeometry(): THREE.ShapeGeometry {
  const geo = new THREE.ShapeGeometry(
    roundedRectShape(CARD.width, CARD.height, CARD.cornerRadius),
    12,
  );
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, pos.getX(i) / CARD.width + 0.5, pos.getY(i) / CARD.height + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * The body's grid: rows across the card, placed on the corner arcs so the
 * grid's own rim is the rounded outline, and evenly between them. Each row
 * spans the card's width at its height.
 */
const ARC = 10;
const SPAN = 12;
const COLS = 12;

/**
 * One card's body. The three geometries hold the same bend at all times:
 * `front` for the faces on the front (print, art, laminate), `back` for the
 * reverse in its own frame (it faces the other way: x and z mirrored), and
 * `edge` for the ring between them.
 */
export interface CardBody {
  front: THREE.BufferGeometry;
  back: THREE.BufferGeometry;
  edge: THREE.BufferGeometry;
  /** Where each grid vertex lies on the flat card, cm from its middle. */
  x: Float32Array;
  y: Float32Array;
  /** The rim, counter-clockwise: indices into the grid. */
  rim: Uint16Array;
  /** The bend last written. */
  drawn: { nx: number; ny: number; d: number };
}

const uvOf = (x: number, y: number): [number, number] => [
  x / CARD.width + 0.5,
  y / CARD.height + 0.5,
];

function face(
  x: Float32Array,
  y: Float32Array,
  index: number[],
  bounds: THREE.Sphere,
): THREE.BufferGeometry {
  const n = x.length;
  const position = new Float32Array(n * 3);
  const normal = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    position[i * 3] = x[i];
    position[i * 3 + 1] = y[i];
    normal[i * 3 + 2] = 1;
    uv.set(uvOf(x[i], y[i]), i * 2);
  }
  const geo = new THREE.BufferGeometry();
  const p = new THREE.BufferAttribute(position, 3);
  const nm = new THREE.BufferAttribute(normal, 3);
  p.setUsage(THREE.DynamicDrawUsage);
  nm.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", p);
  geo.setAttribute("normal", nm);
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  // Fixed, and wide enough for any bend: the positions move every frame of a
  // turn, and the picking ray and the culling both read this.
  geo.boundingSphere = bounds.clone();
  return geo;
}

export function createCardBody(): CardBody {
  const hw = CARD.width / 2;
  const hh = CARD.height / 2;
  const r = CARD.cornerRadius;
  const t = CARD.thickness;
  // Rows, bottom to top: each one's height and half width.
  const rowY: number[] = [];
  const rowHalf: number[] = [];
  for (let k = 0; k <= ARC; k++) {
    const a = ((k / ARC) * Math.PI) / 2;
    rowY.push(-hh + r - r * Math.cos(a));
    rowHalf.push(hw - r + r * Math.sin(a));
  }
  for (let m = 1; m < SPAN; m++) {
    rowY.push(-hh + r + (2 * (hh - r) * m) / SPAN);
    rowHalf.push(hw);
  }
  for (let k = ARC; k >= 0; k--) {
    const a = ((k / ARC) * Math.PI) / 2;
    rowY.push(hh - r + r * Math.cos(a));
    rowHalf.push(hw - r + r * Math.sin(a));
  }
  const rows = rowY.length;
  const across = COLS + 1;
  const x = new Float32Array(rows * across);
  const y = new Float32Array(rows * across);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < across; j++) {
      x[i * across + j] = rowHalf[i] * ((2 * j) / COLS - 1);
      y[i * across + j] = rowY[i];
    }
  const index: number[] = [];
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < COLS; j++) {
      const a = i * across + j;
      const d = a + across;
      index.push(a, a + 1, d, a + 1, d + 1, d);
    }

  // The rim, counter-clockwise from the bottom left: along the bottom, up
  // the right ends of the rows, back along the top, down the left ends.
  const rim: number[] = [];
  for (let j = 0; j < across; j++) rim.push(j);
  for (let i = 1; i < rows - 1; i++) rim.push(i * across + COLS);
  for (let j = COLS; j >= 0; j--) rim.push((rows - 1) * across + j);
  for (let i = rows - 2; i >= 1; i--) rim.push(i * across);

  const bounds = new THREE.Sphere(new THREE.Vector3(), Math.hypot(hw, hh) + FLEX.max + t);

  // The edge: two vertices to each rim point, half the card's thickness
  // either side of it, facing outward. It carries the card's own UVs, so a
  // pointer on the edge reads as a pointer on the rim of the face.
  const count = rim.length;
  const ePos = new Float32Array(count * 6);
  const eNormal = new Float32Array(count * 6);
  const eUv = new Float32Array(count * 4);
  const eIndex: number[] = [];
  rim.forEach((v, i) => {
    const px = x[v];
    const py = y[v];
    // Outward: straight off a straight side, along the radius round a corner.
    const cx = Math.max(-(hw - r), Math.min(hw - r, px));
    const cy = Math.max(-(hh - r), Math.min(hh - r, py));
    const l = Math.hypot(px - cx, py - cy) || 1;
    const nx = (px - cx) / l;
    const ny = (py - cy) / l;
    ePos.set([px, py, -t / 2, px, py, t / 2], i * 6);
    eNormal.set([nx, ny, 0, nx, ny, 0], i * 6);
    eUv.set([...uvOf(px, py), ...uvOf(px, py)], i * 4);
    const a = i * 2;
    const b = ((i + 1) % count) * 2;
    eIndex.push(a, b, a + 1, b, b + 1, a + 1);
  });
  const edge = new THREE.BufferGeometry();
  const ep = new THREE.BufferAttribute(ePos, 3);
  ep.setUsage(THREE.DynamicDrawUsage);
  edge.setAttribute("position", ep);
  edge.setAttribute("normal", new THREE.BufferAttribute(eNormal, 3));
  edge.setAttribute("uv", new THREE.BufferAttribute(eUv, 2));
  edge.setIndex(eIndex);
  edge.boundingSphere = bounds.clone();

  return {
    front: face(x, y, index, bounds),
    back: face(x, y, index, bounds),
    edge,
    x,
    y,
    rim: Uint16Array.from(rim),
    drawn: { nx: 1, ny: 0, d: 0 },
  };
}

/**
 * Writes a bend into a card's body: heights and normals on both faces, and
 * the edge between them. A flat card is written exactly flat. False when the
 * body already holds this bend (the usual frame: a card at rest costs nothing).
 */
export function bendCardBody(body: CardBody, b: Bend): boolean {
  const was = body.drawn;
  if (b.d === was.d && (b.d === 0 || (b.nx === was.nx && b.ny === was.ny))) return false;
  was.d = b.d;
  was.nx = b.nx;
  was.ny = b.ny;
  const { x, y, rim } = body;
  const frontP = body.front.attributes.position as THREE.BufferAttribute;
  const frontN = body.front.attributes.normal as THREE.BufferAttribute;
  const backP = body.back.attributes.position as THREE.BufferAttribute;
  const backN = body.back.attributes.normal as THREE.BufferAttribute;
  const edgeP = body.edge.attributes.position as THREE.BufferAttribute;
  const fp = frontP.array as Float32Array;
  const fn = frontN.array as Float32Array;
  const bp = backP.array as Float32Array;
  const bn = backN.array as Float32Array;
  const ep = edgeP.array as Float32Array;
  const inv = 1 / b.l;
  // Height d * s|s| along the bend, s running -1..1 across the card: its
  // slope along the bend is 2d|s| / l.
  const k = 2 * b.d * inv;
  for (let i = 0; i < x.length; i++) {
    const o = i * 3;
    // The front, in the card's own frame.
    const s = (x[i] * b.nx + y[i] * b.ny) * inv;
    const a = Math.abs(s);
    fp[o + 2] = b.d * s * a;
    let gx = k * a * b.nx;
    let gy = k * a * b.ny;
    let m = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    fn[o] = -gx * m;
    fn[o + 1] = -gy * m;
    fn[o + 2] = m;
    // The reverse, in its frame: the same surface seen from behind, so its
    // x and its z both run the other way.
    const sr = (-x[i] * b.nx + y[i] * b.ny) * inv;
    const ar = Math.abs(sr);
    bp[o + 2] = -b.d * sr * ar;
    gx = k * ar * b.nx;
    gy = k * ar * b.ny;
    m = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    bn[o] = -gx * m;
    bn[o + 1] = gy * m;
    bn[o + 2] = m;
  }
  const half = CARD.thickness / 2;
  for (let i = 0; i < rim.length; i++) {
    const h = fp[rim[i] * 3 + 2];
    ep[i * 6 + 2] = h - half;
    ep[i * 6 + 5] = h + half;
  }
  frontP.needsUpdate = true;
  frontN.needsUpdate = true;
  backP.needsUpdate = true;
  backN.needsUpdate = true;
  edgeP.needsUpdate = true;
  return true;
}

export function disposeCardBody(body: CardBody): void {
  body.front.dispose();
  body.back.dispose();
  body.edge.dispose();
}
