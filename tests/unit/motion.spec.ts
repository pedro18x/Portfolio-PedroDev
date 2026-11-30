import { expect, test } from "@playwright/test";
import * as THREE from "three";
import { createPouchGeometry, deformStrip } from "../../lib/pack/pouch-geometry";
import { createRig, handRest } from "../../lib/pack/rig";
import { applyEntrance, finishEntrance, primeEntrance } from "../../lib/pack/entrance";
import { followTearHand } from "../../lib/pack/tear-motion";
import { packPose } from "../../lib/pack/layout";
import { CAMERA, PACK, TEAR } from "../../lib/pack/tunables";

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
