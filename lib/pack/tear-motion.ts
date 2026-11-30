import type { Vec3 } from "./rig";

/** Exact critically damped step. The pouch owns both position and velocity. */
export function followTearHand(
  hand: Vec3,
  velocity: Vec3,
  target: Vec3,
  dt: number,
  response: number,
): boolean {
  const decay = Math.exp(-response * dt);
  let moving = false;
  for (const axis of ["x", "y", "z"] as const) {
    const offset = hand[axis] - target[axis];
    const carry = velocity[axis] + response * offset;
    hand[axis] = target[axis] + (offset + carry * dt) * decay;
    velocity[axis] = (velocity[axis] - response * carry * dt) * decay;
    if (Math.abs(hand[axis] - target[axis]) > 1e-4 || Math.abs(velocity[axis]) > 1e-3) {
      moving = true;
    } else {
      hand[axis] = target[axis];
      velocity[axis] = 0;
    }
  }
  return moving;
}
