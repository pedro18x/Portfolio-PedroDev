/**
 * Trackball spin helpers for the pack. Lives apart from rig.ts so that three.js
 * is only loaded with the scene chunk.
 */
import * as THREE from "three";
import type { Rig } from "./rig";

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();

/** Give the rig its quaternion once the scene module is loaded. Idempotent. */
export function ensureSpin(rig: Rig): void {
  if (!rig.packSpin) rig.packSpin = new THREE.Quaternion();
}

/** Rotate the pack's spin by screen-space angles (radians): ax about X, ay about Y. */
export function spinBy(rig: Rig, ax: number, ay: number): void {
  tmpQ.setFromAxisAngle(AXIS_Y, ay);
  rig.packSpin.premultiply(tmpQ);
  tmpQ.setFromAxisAngle(AXIS_X, ax);
  rig.packSpin.premultiply(tmpQ);
}

/** Dot of the pack's forward axis with the camera axis: 1 = squarely facing the viewer. */
export function packFacing(rig: Rig): number {
  return tmpV.set(0, 0, 1).applyQuaternion(rig.packSpin).z;
}
