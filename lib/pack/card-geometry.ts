/**
 * A card is three meshes sharing one outline: a front face, a reverse face,
 * and an edge ring. Faces are ShapeGeometry with UVs remapped to 0..1 so
 * canvas textures map exactly; the edge is a quad strip along the outline.
 */
import * as THREE from "three";
import { CARD } from "./tunables";

export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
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

/** Face geometry in the XY plane, facing +Z, UVs 0..1 across the card. */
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

/** The edge of a card this size: see edgeGeometry. */
export const cardEdgeGeometry = (): THREE.BufferGeometry =>
  edgeGeometry(CARD.width, CARD.height, CARD.cornerRadius, CARD.thickness);

/** Thin edge ring between z = -t/2 and z = +t/2, normals pointing outward. */
export function edgeGeometry(w: number, h: number, r: number, t: number): THREE.BufferGeometry {
  const points = roundedRectShape(w, h, r).getPoints(16);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const q = points[(i + 1) % n];
    // outward normal of the segment p→q (path is counter-clockwise)
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dy / len;
    const ny = -dx / len;
    positions.push(p.x, p.y, -t / 2, p.x, p.y, t / 2);
    normals.push(nx, ny, 0, nx, ny, 0);
    uvs.push(i / n, 0, i / n, 1);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  return geo;
}
