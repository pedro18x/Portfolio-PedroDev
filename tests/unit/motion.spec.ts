import { expect, test } from "@playwright/test";
import * as THREE from "three";
import { createPouchGeometry, deformStrip } from "../../lib/pack/pouch-geometry";
import { createRig, handRest } from "../../lib/pack/rig";
import { applyEntrance, finishEntrance, primeEntrance } from "../../lib/pack/entrance";
import { followTearHand } from "../../lib/pack/tear-motion";
import {
  depthOrder,
  coastPose,
  worldPerPx,
  gatherPose,
  handPose,
  isMobile,
  openingFanPose,
  packPose,
  packUp,
  stackPose,
  wideDealPose,
} from "../../lib/pack/layout";
import { CAMERA, CARD, EASE, PACK, TEAR, TIMING } from "../../lib/pack/tunables";

test.describe("motion continuity", () => {
  test("a ribbon column crossing the tear front has no positional jump", () => {
    const geo = createPouchGeometry();
    try {
      const state = { progress: 0, hand: handRest(), mouth: 0, recoil: 0, edge: 0 };
      for (const progress of [1 / 84, 17 / 84, 37 / 84, 63 / 84, 83 / 84]) {
        state.progress = progress - 1e-6;
        deformStrip(geo.strip, state);
        const before = Float32Array.from(geo.strip.geo.attributes.position.array);
        state.progress = progress + 1e-6;
        deformStrip(geo.strip, state);
        const after = geo.strip.geo.attributes.position.array;
        let jump = 0;
        for (let i = 0; i < before.length; i++)
          jump = Math.max(jump, Math.abs(after[i] - before[i]));
        // Two millionths of travel must not jump a visible fraction of a millimetre.
        expect(jump, `tear front at ${progress}`).toBeLessThan(0.002);
      }
    } finally {
      geo.dispose();
    }
  });

  test("hand response carries velocity and agrees at 60 and 120 Hz", () => {
    const run = (hz: number) => {
      const hand = { x: 0, y: 0, z: 0 };
      const velocity = { x: 0, y: 0, z: 0 };
      const target = { x: 3, y: 1, z: 0.5 };
      for (let i = 0; i < hz / 12; i++)
        followTearHand(hand, velocity, target, 1 / hz, TEAR.handFollow);
      return { hand, velocity };
    };
    const a = run(60);
    const b = run(120);
    expect(a.hand.x).toBeCloseTo(b.hand.x, 6);
    expect(a.velocity.x).toBeCloseTo(b.velocity.x, 6);
    expect(a.hand.x).toBeLessThan(3);
    const before = a.hand.x;
    followTearHand(a.hand, a.velocity, { x: -3, y: 0, z: 0 }, 1e-6, TEAR.handFollow);
    expect(a.hand.x).toBeGreaterThan(before);
    expect(a.hand.x - before).toBeLessThan(0.001);
    expect(a.velocity.x).toBeGreaterThan(0);
  });

  test("card moves respond immediately, build speed and land without reversing", () => {
    for (const [ease, duration] of [
      [EASE.travel, TIMING.pickup],
      [EASE.travel, TIMING.putBack],
      [EASE.flip, TIMING.flip],
    ] as const) {
      const frame = 1 / (30 * duration);
      const first = ease(frame);
      expect(ease(0)).toBe(0);
      expect(first).toBeGreaterThan(0);
      expect(first).toBeLessThan(0.15);
      expect(ease(2 * frame) - first).toBeGreaterThan(first);
      for (let i = 1; i <= 60; i++) expect(ease(i / 60)).toBeGreaterThan(ease((i - 1) / 60));
      expect(ease(1)).toBe(1);
      expect(1 - ease(1 - frame)).toBeLessThan(first);
    }
    // The wide hand must still be below the returning card when the
    // stacking order changes, or a neighbour pops in front of the print.
    const contact = TIMING.putBackContact;
    expect(EASE.travel(contact)).toBeGreaterThan(0.8);
    expect(EASE.rejoin(contact)).toBeLessThan(0.4);
    expect(EASE.rejoin(0)).toBe(0);
    expect(EASE.rejoin(1)).toBe(1);

    // Keep both faces readable for comparable portions of the turn.
    expect(EASE.flip(0.4)).toBeLessThan(0.5);
    expect(EASE.flip(0.55)).toBeGreaterThan(0.5);
  });

  test("the opening fits the frame and the wide deal spreads continuously into the hand", () => {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      const pack = packPose(vp);
      const up = packUp(pack);
      const hand = Array.from({ length: 5 }, (_, i) => handPose(vp, i, 2));
      const slots = depthOrder(hand, pack);
      const stack = slots.map((slot) => {
        const p = stackPose(slot, pack);
        for (const axis of ["x", "y", "z"] as const) p[axis] += up[axis] * TIMING.liftOut * pack.s;
        return p;
      });
      const mobile = isMobile(vp);
      const fan = mobile ? slots.map((slot, i) => openingFanPose(vp, i, slot)) : hand;
      let lastSpan = 0;
      const camera = new THREE.PerspectiveCamera(CAMERA.fov, vp.width / vp.height, 1, 120);
      camera.position.z = CAMERA.distance;
      camera.updateMatrixWorld();
      let extent = 0;
      for (let frame = 0; frame <= 20; frame++) {
        const u = frame / 20;
        const poses = stack.map((p, i) =>
          mobile ? gatherPose(p, fan[i], pack, u, u, 0) : wideDealPose(p, fan[i], pack, i, u),
        );
        expect(depthOrder(poses, pack)).toEqual(slots);
        if (!mobile) {
          const span = poses[4].x - poses[0].x;
          expect(span).toBeGreaterThan(lastSpan);
          lastSpan = span;
          if (u === 1) {
            poses.forEach((pose, i) => {
              for (const key of Object.keys(pose) as (keyof typeof pose)[])
                expect(pose[key]).toBeCloseTo(hand[i][key], 8);
            });
          }
        }
        for (const p of poses) {
          const turn = new THREE.Euler(p.rx, p.ry, p.rz);
          for (const x of [-1, 1])
            for (const y of [-1, 1]) {
              const corner = new THREE.Vector3((x * CARD.width) / 2, (y * CARD.height) / 2, 0)
                .multiplyScalar(p.s)
                .applyEuler(turn)
                .add(new THREE.Vector3(p.x, p.y, p.z))
                .project(camera);
              extent = Math.max(extent, Math.abs(corner.x), Math.abs(corner.y));
            }
        }
      }
      expect(extent, `${vp.width}×${vp.height}: outermost corner`).toBeLessThan(1);
    }
  });

  test("the first frame contains the whole pack and the camera hands over without a jump", () => {
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 412, height: 839 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      const rig = createRig(5);
      primeEntrance(rig, vp);
      const camera = new THREE.PerspectiveCamera(CAMERA.fov, vp.width / vp.height, 1, 120);
      const c = rig.camera;
      camera.position.set(c.x, c.y, c.z);
      camera.lookAt(c.tx, c.ty, c.tz);
      camera.updateMatrixWorld();
      const p = rig.pack;
      const rotation = new THREE.Euler(p.rx, p.ry, p.rz);
      const normal = new THREE.Vector3(0, 0, 1).applyEuler(rotation);
      const sight = camera.position
        .clone()
        .sub(new THREE.Vector3(p.x, p.y, p.z))
        .normalize();
      // The first image shows the pack at three quarters (2026-11-13): about
      // 53 degrees off its face on a desktop, 46 on a phone. The face reads,
      // turned; never the edge-on sliver it replaced.
      expect(normal.dot(sight)).toBeGreaterThan(0.5);
      expect(normal.dot(sight)).toBeLessThan(0.75);
      for (const x of [-PACK.width * 0.525, PACK.width * 0.525]) {
        for (const y of [-PACK.height / 2, PACK.height / 2]) {
          for (const z of [-0.6, 0.6]) {
            const point = new THREE.Vector3(x, y, z)
              .multiplyScalar(p.s)
              .applyEuler(rotation)
              .add(new THREE.Vector3(p.x, p.y, p.z))
              .project(camera);
            expect(Math.abs(point.x), `${vp.width} wide: pack edge`).toBeLessThan(0.9);
            expect(Math.abs(point.y), `${vp.height} high: pack edge`).toBeLessThan(0.9);
          }
        }
      }
      Object.assign(rig.entrance, { d: 1, u: 1, w: 1, g: 1 });
      applyEntrance(rig, vp);
      const last = { ...rig.camera };
      const pack = { ...rig.pack };
      const graze = { ...rig.graze };
      finishEntrance(rig, vp);
      // Reveal to the approved resting angle, which is intentionally not face-on.
      expect(rig.pack).toEqual(packPose(vp));
      for (const key of Object.keys(last) as (keyof typeof last)[])
        expect(rig.camera[key]).toBeCloseTo(last[key], 10);
      expect(rig.pack).toEqual(pack);
      for (const key of Object.keys(graze) as (keyof typeof graze)[])
        expect(rig.graze[key]).toBeCloseTo(graze[key], 10);
    }
  });
});

test.describe("the coast folded into the print", () => {
  for (const [width, height] of [
    [375, 812],
    [768, 1024],
    [1280, 800],
    [1920, 1080],
  ]) {
    test(`${width} px keeps one horizon and lands exactly in the hand`, () => {
      const vp = { width, height };
      const pack = packPose(vp);
      const hand = Array.from({ length: 5 }, (_, i) => handPose(vp, i, 2));
      const at = (t: number) => hand.map((p, i) => coastPose(vp, pack, i, t, p));
      const folded = at(0);
      const open = at(0.5);
      const gutter = 2 * worldPerPx(vp);
      const w = open[2].s * CARD.width;
      for (const [i, p] of open.entries()) {
        // Thickness displaces the folded packet along its own tilted normal.
        const separation = new THREE.Vector3(
          folded[i].x - folded[2].x,
          folded[i].y - folded[2].y,
          folded[i].z - folded[2].z,
        ).applyEuler(new THREE.Euler(-pack.rx, -pack.ry, 0, "ZYX"));
        expect(separation.x).toBeCloseTo(0, 6);
        expect(separation.y).toBeCloseTo(0, 6);
        if (i !== 2) expect(folded[i].z).toBeLessThan(folded[2].z);
        expect(p.ry).toBeCloseTo(Math.PI);
        expect(p.y).toBe(open[2].y);
        expect(p.z).toBe(open[2].z);
        expect(p.x).toBeCloseTo((i - 2) * (w + gutter));
        if (!isMobile(vp)) expect(Math.abs(p.x) + w / 2).toBeLessThan((width * worldPerPx(vp)) / 2);
        for (const key of Object.keys(p) as (keyof typeof p)[]) {
          expect(at(1)[i][key]).toBeCloseTo(hand[i][key], 6);
        }
      }
      // 03 stays upright while both pairs fold away behind it.
      for (const t of [0.12, 0.2, 0.3, 0.38]) {
        const row = at(t);
        expect(Math.cos(row[2].ry)).toBeLessThan(-0.9);
        expect(row[1].ry + row[3].ry).toBeCloseTo(2 * row[2].ry);
        expect(row[4].ry).toBeCloseTo(row[2].ry);
      }
    });
  }
});
