"use client";

import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { edgeGeometry, roundedRectShape } from "@/lib/pack/card-geometry";
import { faceUp, PAIR_COLS, PAIR_KINDS, tileRect, TILE_H, TILE_W } from "@/lib/pack/pairs";
import type { Rig } from "@/lib/pack/rig";
import { drawTileShadow, PAIR_BACK, PAIR_CELL } from "@/lib/pack/textures";
import { CARD, TIMING } from "@/lib/pack/tunables";
import type { PairsGame } from "./scene";

/** A tile's size in world cm: the reverse is 504 design units across. */
const W = (TILE_W / 504) * CARD.width;
const H = (TILE_H / 504) * CARD.width;
const RADIUS = W * 0.072;
/** Its own thickness, and how high its middle lies at rest. */
const THICK = 0.045;
const REST = 0.012 + THICK / 2;
/** Off the reverse: an open card waiting for its pair, one under the pointer, one held down. */
const OPEN = 0.1;
const HOVER = 0.09;
const PRESS = -0.012;

/** A tile's place: its slot, and the hair off square a hand leaves (fixed per slot). */
const PLACES = Array.from({ length: PAIR_KINDS * 2 }, (_, i) => {
  const r = tileRect(i);
  const a = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  const b = Math.sin(i * 78.233 + 1.7) * 12543.123;
  const wobble = a - Math.floor(a) - 0.5;
  const drift = b - Math.floor(b) - 0.5;
  return {
    x: (r.x - 0.5) * CARD.width + drift * 0.03,
    y: (0.5 - r.y) * CARD.height + wobble * 0.03,
    rz: wobble * 0.034,
  };
});
/** The middle of the grid, where the cards gather to be shuffled. */
const PILE = {
  x: PLACES.reduce((s, p) => s + p.x, 0) / PLACES.length,
  y: PLACES.reduce((s, p) => s + p.y, 0) / PLACES.length,
};

/** A tile face whose uv is one cell of the atlas. */
function face(cell: number): THREE.ShapeGeometry {
  const g = new THREE.ShapeGeometry(roundedRectShape(W, H, RADIUS), 6);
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
  surface: THREE.Texture;
  reducedMotion: boolean;
}

/**
 * The game's twelve tiles, small cards lying on the Interests reverse: matte
 * stock with the mark inlaid in silver, art to the edge on the other side, a
 * thickness and a shadow of their own. A tile lifts by its own half width as
 * it turns, so it never cuts into the card under it. An open one stays
 * raised until its pair is found; a found pair lies flat. They are looked at,
 * never raycast: presses reach the reverse, and the scene finds the tile from
 * its uv (tileAt).
 */
export function PairTiles({ rig, index, game, atlas, surface, reducedMotion }: PairTilesProps) {
  const { pairs, focus, keyed, deals } = game;
  const invalidate = useThree((s) => s.invalidate);
  const root = useRef<THREE.Group>(null);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const shadows = useRef<(THREE.Mesh | null)[]>([]);
  const mark = useRef<THREE.Mesh>(null);
  /** Drawn once while still inside the sealed pack, so the first turn to this reverse builds nothing. */
  const drawn = useRef(false);
  /** Per tile: 0 face down to 1 face up, how far it is raised, and its way to the pile (0 home, 1 gathered). */
  const tiles = useRef(pairs.deck.map(() => ({ turn: 0, raise: 0, touch: 0, pile: 0 })));

  const geo = useMemo(
    () => ({
      faces: Array.from({ length: PAIR_KINDS + 1 }, (_, cell) => face(cell)),
      edge: edgeGeometry(W, H, RADIUS, THICK),
      shadow: new THREE.PlaneGeometry(W * 1.6, (H * 256) / 184),
    }),
    [],
  );
  useEffect(
    () => () => {
      geo.faces.forEach((g) => g.dispose());
      geo.edge.dispose();
      geo.shadow.dispose();
    },
    [geo],
  );
  const mats = useMemo(() => {
    const shadowMap = new THREE.CanvasTexture(drawTileShadow());
    return {
      picture: new THREE.MeshPhysicalMaterial({
        map: atlas,
        roughness: 0.9,
        envMapIntensity: 0.08,
      }),
      // Matte stock; only the mark is metal, and only it takes the studio.
      back: new THREE.MeshPhysicalMaterial({
        map: atlas,
        roughnessMap: surface,
        metalnessMap: surface,
        bumpMap: surface,
        bumpScale: 0.35,
        roughness: 1,
        metalness: 1,
        envMapIntensity: 1.1,
      }),
      edge: new THREE.MeshStandardMaterial({ color: "#b9bdb7", roughness: 0.85 }),
      shadowMap,
    };
  }, [atlas, surface]);
  useEffect(
    () => () => {
      mats.picture.dispose();
      mats.back.dispose();
      mats.edge.dispose();
      mats.shadowMap.dispose();
    },
    [mats],
  );
  /** One material per shadow: each fades on its own as its tile rises. */
  const shade = useMemo(
    () =>
      pairs.deck.map(
        () =>
          new THREE.MeshBasicMaterial({
            color: "#272a29",
            alphaMap: mats.shadowMap,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mats],
  );
  useEffect(() => () => shade.forEach((m) => m.dispose()), [shade]);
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
    const t = tiles.current;
    pairs.deck.forEach((_, i) => {
      const turn = faceUp(pairs, i) ? 1 : 0;
      const raise = pairs.open.includes(i) ? 1 : 0;
      if (reducedMotion) {
        gsap.killTweensOf(t[i]);
        Object.assign(t[i], { turn, raise, pile: 0 });
        return;
      }
      gsap.to(t[i], {
        turn,
        duration: keyed ? TIMING.keyboard : turn ? 0.36 : 0.3,
        ease: "power3.out",
        overwrite: "auto",
        onUpdate: invalidate,
      });
      gsap.to(t[i], {
        raise,
        duration: keyed ? TIMING.keyboard : 0.3,
        ease: "power3.out",
        overwrite: "auto",
        onUpdate: invalidate,
      });
    });
    invalidate();
  }, [pairs, reducedMotion, keyed, invalidate]);

  // Shuffle: the cards gather into a pile, and go back out one after another.
  const dealt = useRef(deals);
  useEffect(() => {
    if (dealt.current === deals) return;
    dealt.current = deals;
    if (reducedMotion) return;
    const t = tiles.current;
    t.forEach((x, i) => {
      gsap.to(x, {
        pile: 1,
        duration: 0.3,
        delay: 0.1,
        ease: "power2.inOut",
        overwrite: "auto",
        onUpdate: invalidate,
      });
      gsap.to(x, {
        pile: 0,
        duration: 0.4,
        delay: 0.44 + (i % PAIR_COLS) * 0.024 + Math.floor(i / PAIR_COLS) * 0.062,
        ease: "power3.out",
        overwrite: false,
        onUpdate: invalidate,
      });
    });
  }, [deals, reducedMotion, invalidate]);
  useEffect(() => {
    const t = tiles.current;
    return () => t.forEach((x) => gsap.killTweensOf(x));
  }, []);
  useEffect(() => {
    invalidate();
  }, [focus, invalidate]);

  useFrame((_, dt) => {
    // Only the reverse shows them, and they fade with their card.
    const up = Math.cos(rig.flip[index].v * Math.PI) * Math.cos(rig.grab[index].v) < 0.05;
    if (root.current) root.current.visible = up || (rig.cardsInPack && !drawn.current);
    if (!up) return;
    const o = rig.opacity[index].v;
    for (const m of [mats.picture, mats.back, mats.edge]) {
      if (m.opacity === o) continue;
      m.opacity = o;
      m.transparent = o < 1;
      m.depthWrite = o >= 0.999;
    }
    const ease = 1 - Math.exp(-Math.min(dt, 0.05) * 18);
    tiles.current.forEach((t, i) => {
      const g = groups.current[i];
      const s = shadows.current[i];
      if (!g || !s) return;
      const found = pairs.won[i];
      // The pointer's lift follows the pointer, not a tween: it can change every frame.
      const want =
        rig.tile.press === i ? PRESS : rig.tile.hover === i && !found && !reducedMotion ? HOVER : 0;
      if (Math.abs(want - t.touch) > 0.0005) {
        t.touch += (want - t.touch) * ease;
        invalidate();
      } else t.touch = want;
      const a = t.turn * Math.PI;
      const swing = Math.abs(Math.sin(a)) * (W / 2 + 0.02);
      const lift = Math.max(t.raise * OPEN + t.touch, PRESS) + swing;
      const p = PLACES[i];
      const home = 1 - t.pile;
      g.position.set(
        PILE.x + (p.x - PILE.x) * home,
        PILE.y + (p.y - PILE.y) * home,
        // Gathered, they stack by a card's thickness and travel above the ones still down.
        REST + lift + t.pile * (0.03 + i * THICK) + Math.sin(t.pile * Math.PI) * 0.12,
      );
      g.rotation.set(0, a, p.rz * home + t.pile * p.rz * 3);
      // The key light is up and to the right: a raised card's shadow slips down and left, softer.
      const rise = Math.min(1, lift / 0.5);
      s.position.set(g.position.x - 0.025 - lift * 0.22, g.position.y - 0.045 - lift * 0.3, 0.004);
      s.rotation.z = g.rotation.z;
      s.scale.set(Math.max(0.12, Math.abs(Math.cos(a))) * (1 + rise * 0.14), 1 + rise * 0.1, 1);
      shade[i].opacity = o * (0.3 - rise * 0.14) * (1 - t.pile * 0.8);
    });
    const m = mark.current;
    if (m) {
      m.visible = focus !== null;
      if (focus !== null) {
        const g = groups.current[focus];
        if (g) {
          m.position.copy(g.position);
          m.position.z += THICK;
          m.rotation.z = g.rotation.z;
        }
      }
    }
  });

  return (
    <group ref={root}>
      {pairs.deck.map((_, i) => (
        <mesh
          key={`shadow-${i}`}
          ref={(m) => {
            shadows.current[i] = m;
          }}
          geometry={geo.shadow}
          material={shade[i]}
          renderOrder={1}
          raycast={() => null}
        />
      ))}
      {pairs.deck.map((kind, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g;
          }}
        >
          <mesh
            geometry={geo.faces[PAIR_BACK]}
            material={mats.back}
            position={[0, 0, THICK / 2]}
            onAfterRender={() => {
              drawn.current = true;
            }}
            receiveShadow
            raycast={() => null}
          />
          <mesh
            geometry={geo.faces[kind]}
            material={mats.picture}
            position={[0, 0, -THICK / 2]}
            rotation={[0, Math.PI, 0]}
            receiveShadow
            raycast={() => null}
          />
          <mesh geometry={geo.edge} material={mats.edge} raycast={() => null} />
        </group>
      ))}
      <mesh ref={mark} material={ring} visible={false} renderOrder={2} raycast={() => null}>
        <planeGeometry args={[W * 1.09, H * 1.06]} />
      </mesh>
    </group>
  );
}
