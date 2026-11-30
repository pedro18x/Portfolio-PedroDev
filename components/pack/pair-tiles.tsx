"use client";

import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { faceUp, PAIR_KINDS, tileRect, TILE_H, TILE_W } from "@/lib/pack/pairs";
import type { Rig } from "@/lib/pack/rig";
import { PAIR_BACK, PAIR_CELL } from "@/lib/pack/textures";
import { CARD, TIMING } from "@/lib/pack/tunables";
import type { PairsGame } from "./scene";

/** A tile's size in world cm: the reverse is 504 design units across. */
const W = (TILE_W / 504) * CARD.width;
const H = (TILE_H / 504) * CARD.width;
/** How far a tile lies off the reverse, and its own thickness. */
const REST = 0.03;
const THICK = 0.012;

/** A rounded tile face whose uv is one cell of the atlas. */
function face(cell: number): THREE.ShapeGeometry {
  const r = W * 0.075;
  const s = new THREE.Shape();
  s.moveTo(-W / 2 + r, -H / 2);
  s.lineTo(W / 2 - r, -H / 2);
  s.absarc(W / 2 - r, -H / 2 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(W / 2, H / 2 - r);
  s.absarc(W / 2 - r, H / 2 - r, r, 0, Math.PI / 2, false);
  s.lineTo(-W / 2 + r, H / 2);
  s.absarc(-W / 2 + r, H / 2 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-W / 2, -H / 2 + r);
  s.absarc(-W / 2 + r, -H / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ShapeGeometry(s, 5);
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  const { cols, rows } = PAIR_CELL;
  for (let k = 0; k < pos.count; k++) {
    const u = pos.getX(k) / W + 0.5;
    const v = pos.getY(k) / H + 0.5;
    uv.setXY(k, ((cell % cols) + u) / cols, (rows - 1 - Math.floor(cell / cols) + v) / rows);
  }
  return g;
}

interface PairTilesProps {
  rig: Rig;
  /** The card whose reverse the tiles lie on. */
  index: number;
  game: PairsGame;
  atlas: THREE.Texture;
  reducedMotion: boolean;
}

/**
 * The game's twelve tiles, real cards lying on the Interests reverse: a tile
 * lifts by its own half width as it turns, so it never cuts into the card
 * under it, and lands face up. They are looked at, never raycast: presses
 * reach the reverse, and the scene finds the tile from its uv (tileAt).
 */
export function PairTiles({ rig, index, game, atlas, reducedMotion }: PairTilesProps) {
  const { pairs, focus, keyed } = game;
  const invalidate = useThree((s) => s.invalidate);
  const root = useRef<THREE.Group>(null);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const mark = useRef<THREE.Mesh>(null);
  /** Drawn once while still inside the sealed pack, so the first turn to this reverse builds nothing. */
  const drawn = useRef(false);
  /** 0 face down, 1 face up, for each tile. */
  const turns = useRef(pairs.deck.map(() => ({ v: 0 })));

  const faces = useMemo(
    () => Array.from({ length: PAIR_KINDS * 2 + 1 }, (_, cell) => face(cell)),
    [],
  );
  useEffect(() => () => faces.forEach((g) => g.dispose()), [faces]);
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: atlas,
        roughness: 0.9,
        metalness: 0,
        envMapIntensity: 0.08,
      }),
    [atlas],
  );
  useEffect(() => () => material.dispose(), [material]);
  // The backs are satin silver: the studio slides over them as the card tilts,
  // never strongly enough to tint them.
  const metal = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: atlas,
        roughness: 0.42,
        metalness: 0.35,
        envMapIntensity: 0.7,
        clearcoat: 0.25,
        clearcoatRoughness: 0.35,
      }),
    [atlas],
  );
  useEffect(() => () => metal.dispose(), [metal]);
  const ring = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 126;
    c.height = 176;
    const ctx = c.getContext("2d")!;
    ctx.strokeStyle = "#272a29";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(5, 5, 116, 166, 14);
    ctx.stroke();
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  }, []);
  useEffect(
    () => () => {
      ring.map?.dispose();
      ring.dispose();
    },
    [ring],
  );

  useEffect(() => {
    const t = turns.current;
    pairs.deck.forEach((_, i) => {
      const to = faceUp(pairs, i) ? 1 : 0;
      if (reducedMotion) {
        gsap.killTweensOf(t[i]);
        t[i].v = to;
        return;
      }
      gsap.to(t[i], {
        v: to,
        duration: keyed ? TIMING.keyboard : to ? 0.36 : 0.3,
        ease: "power3.out",
        overwrite: true,
        onUpdate: invalidate,
      });
    });
    invalidate();
  }, [pairs, reducedMotion, keyed, invalidate]);
  useEffect(() => {
    const t = turns.current;
    return () => t.forEach((x) => gsap.killTweensOf(x));
  }, []);
  useEffect(() => {
    invalidate();
  }, [focus, invalidate]);

  useFrame(() => {
    // Only the reverse shows them, and they fade with their card.
    const up = Math.cos(rig.flip[index].v * Math.PI) * Math.cos(rig.grab[index].v) < 0.05;
    if (root.current) root.current.visible = up || (rig.cardsInPack && !drawn.current);
    if (!up) return;
    const o = rig.opacity[index].v;
    for (const m of [material, metal]) {
      if (m.opacity === o) continue;
      m.opacity = o;
      m.transparent = o < 1;
      m.depthWrite = o >= 0.999;
    }
    groups.current.forEach((g, i) => {
      if (!g) return;
      const a = turns.current[i].v * Math.PI;
      g.rotation.y = a;
      g.position.z = REST + Math.abs(Math.sin(a)) * (W / 2 + 0.02);
    });
    const m = mark.current;
    if (m) {
      m.visible = focus !== null;
      if (focus !== null) {
        const r = tileRect(focus);
        m.position.set((r.x - 0.5) * CARD.width, (0.5 - r.y) * CARD.height, REST + THICK);
      }
    }
  });

  return (
    <group ref={root}>
      {pairs.deck.map((kind, i) => {
        const r = tileRect(i);
        return (
          <group
            key={i}
            ref={(g) => {
              groups.current[i] = g;
            }}
            position={[(r.x - 0.5) * CARD.width, (0.5 - r.y) * CARD.height, REST]}
          >
            <mesh
              geometry={faces[PAIR_BACK]}
              material={metal}
              position={[0, 0, THICK / 2]}
              onAfterRender={() => {
                drawn.current = true;
              }}
              castShadow
              receiveShadow
              raycast={() => null}
            />
            <mesh
              geometry={faces[kind + (pairs.won[i] ? PAIR_KINDS : 0)]}
              material={material}
              position={[0, 0, -THICK / 2]}
              rotation={[0, Math.PI, 0]}
              castShadow
              receiveShadow
              raycast={() => null}
            />
          </group>
        );
      })}
      <mesh ref={mark} material={ring} visible={false} renderOrder={2} raycast={() => null}>
        <planeGeometry args={[W * 1.09, H * 1.06]} />
      </mesh>
    </group>
  );
}
