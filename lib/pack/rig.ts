/**
 * The rig: mutable, per-frame values that GSAP tweens and the scene applies
 * to Three objects every rendered frame. It deliberately lives outside React
 * state. One owner per property: the choreographer for poses and choreography
 * scalars, the pointer handlers for tilt targets and the tear hand, the pouch
 * for the values it derives from the hand (tear progress, the smoothed hand).
 */
import type * as THREE from "three";
import type { Kite } from "./kite";
import { pose, type Pose } from "./layout";
import { PACK, TEAR } from "./tunables";

export interface Tilt {
  x: number; // radians, current
  y: number;
  tx: number; // target
  ty: number;
}

export const tilt = (): Tilt => ({ x: 0, y: 0, tx: 0, ty: 0 });

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Pack-local y of the tear line: the top of the body, the bottom of the lid. */
export const tearY = PACK.height / 2 - PACK.lidHeight;

/** Where the hand rests before a tear: the strip's left corner, just off the face. */
export const handRest = (): Vec3 => ({ x: -PACK.width / 2, y: tearY + 0.3, z: TEAR.handZ });

/**
 * The tear. The hand pinches the strip's left corner and pulls it across the
 * seam; everything else follows from where the hand is.
 */
export interface TearRig {
  /** Where the pointer (or the timeline) wants the hand, pack-local cm. */
  handTarget: Vec3;
  /** The hand the strip follows: eases toward the target. Owned by the pouch. */
  hand: Vec3;
  /** cm/s carried across pointer moves, release and cancellation. Owned by the pouch. */
  handVelocity: Vec3;
  /** 0..1 how far the seam is torn; derived from the hand by the pouch. */
  progress: number;
  /** True while a pointer holds the strip. */
  holding: boolean;
  /** True while the opening timeline runs the hand across the seam (a tap, a button, a key). */
  autoRun: boolean;
  /** 0..1 flight of the detached lid after separation. */
  flight: number;
  /** 0..1 recoil of the pouch as the strip lets go. */
  recoil: number;
  /** 0..1 brightness of the torn film edge. */
  edge: number;
  /** 0..1 how far the mouth gapes once the lid is gone. */
  mouth: number;
}

/** Where the camera is and what it looks at. Owned by the entrance while it plays; at rest afterwards. */
export interface CameraRig {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
}

/** The parameters the opening scene is driven by; its timeline is their only writer. */
export interface EntranceParams {
  /** The first beat's drift, 0..1. */
  d: number;
  /** The reveal: pull-back, target redirect and the pack's turn, 0..1. */
  u: number;
  /** Weight: the settle to rest height with one damped nod, 0..1. */
  w: number;
  /** The grazing light's sweep, 0..1. */
  g: number;
}

export interface Rig {
  pack: Pose;
  camera: CameraRig;
  entrance: EntranceParams;
  /**
   * True while the opening shot carries the still's push-in: from the first
   * frame behind the still until the shot hands over. The camera's lens zoom
   * then follows the still's own animation clock (see `entranceZoom`).
   */
  preroll: boolean;
  /** The grazing light: its world position and intensity gain (the entrance places it; at rest it rims the strip). */
  graze: { x: number; y: number; z: number; gain: number };
  /** Rotation of the studio reflection about vertical (radians). */
  envSpin: number;
  /** Free rotation applied on top of the pack pose (trackball drag). Created by the scene so three.js stays out of the first load. */
  packSpin: THREE.Quaternion;
  /** Angular velocity (rad/s) about screen X and Y, for momentum after release. */
  packVel: { x: number; y: number };
  /** True while a pointer holds the pack (momentum paused). */
  packGrabbed: boolean;
  /** Easing the spin back to identity before opening; null when idle. */
  packReturn: { from: THREE.Quaternion; t: number } | null;
  tear: TearRig;
  /** 0..1 pouch withdrawing away from the cards. */
  withdraw: number;
  /** 0..1 how soft the key light's shadows are: 0 resting near the wall, 1 lifted toward the camera. */
  shadowSoft: number;
  /** 0..1 visibility of the pouch (fades only once it has left the frame). */
  pouchOpacity: number;
  /** 0..1 strength of the sealed pack's resting sway (see IDLE). Boxed so GSAP can tween it. */
  idle: { v: number };
  cards: Pose[];
  /** Turn about the card's vertical axis in half turns (1 = reverse facing the camera). Boxed so GSAP can tween it. */
  flip: { v: number }[];
  /** Turn about the card's horizontal axis in radians while grabbed; settles to 0 (or a full turn). */
  grab: { v: number }[];
  cardTilt: Tilt[];
  /** The Interests reverse's kite: where the pointer leads it, and its flight once it is drawn (lib/pack/kite.ts). */
  kite: { lead: { x: number; y: number } | null; flight: Kite | null };
  /** Hover lift per card (world units), desktop hand only. */
  lift: { v: number }[];
  /** 0..1 opacity per card (receded cards sit at .55). */
  opacity: { v: number }[];
  /** True while the stack is inside the pouch and must follow its tilt. */
  cardsInPack: boolean;
  /**
   * 0..1 how much of each card's reverse print shows: 1 printed, 0 clean
   * paper (the paper flying into the page). Boxed so GSAP can tween it.
   */
  ink: { v: number }[];
  objects: {
    pack: THREE.Group | null;
    strip: THREE.Group | null;
    keyLight: THREE.DirectionalLight | null;
    grazeLight: THREE.DirectionalLight | null;
    cards: (THREE.Group | null)[];
    /** The printed reverse of each card (the calendar is hit-tested on it). */
    cardBacks: (THREE.Mesh | null)[];
    /** The small outline that marks a calendar day on the On GitHub card. */
    calendarMark: THREE.Mesh | null;
    cardTiltGroups: (THREE.Group | null)[];
    cardFlipGroups: (THREE.Group | null)[];
  };
}

export const createTear = (): TearRig => ({
  handTarget: handRest(),
  hand: handRest(),
  handVelocity: { x: 0, y: 0, z: 0 },
  progress: 0,
  holding: false,
  autoRun: false,
  flight: 0,
  recoil: 0,
  edge: 0,
  mouth: 0,
});

export function createRig(count: number): Rig {
  return {
    pack: pose(),
    camera: { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 },
    entrance: { d: 1, u: 1, w: 1, g: 1 },
    preroll: false,
    graze: { x: 3.5, y: 7.5, z: 5.5, gain: 0 },
    envSpin: 0,
    packSpin: null as unknown as THREE.Quaternion,
    packVel: { x: 0, y: 0 },
    packGrabbed: false,
    packReturn: null,
    tear: createTear(),
    withdraw: 0,
    shadowSoft: 0,
    pouchOpacity: 1,
    idle: { v: 0 },
    cards: Array.from({ length: count }, () => pose()),
    flip: Array.from({ length: count }, () => ({ v: 0 })),
    grab: Array.from({ length: count }, () => ({ v: 0 })),
    cardTilt: Array.from({ length: count }, () => tilt()),
    kite: { lead: null, flight: null },
    lift: Array.from({ length: count }, () => ({ v: 0 })),
    opacity: Array.from({ length: count }, () => ({ v: 1 })),
    cardsInPack: true,
    ink: Array.from({ length: count }, () => ({ v: 1 })),
    objects: {
      pack: null,
      strip: null,
      keyLight: null,
      grazeLight: null,
      cards: Array.from({ length: count }, () => null),
      cardBacks: Array.from({ length: count }, () => null),
      calendarMark: null,
      cardTiltGroups: Array.from({ length: count }, () => null),
      cardFlipGroups: Array.from({ length: count }, () => null),
    },
  };
}

/** Write a pose onto a group. */
export function applyPose(obj: THREE.Object3D, p: Pose): void {
  obj.position.set(p.x, p.y, p.z);
  obj.rotation.set(p.rx, p.ry, p.rz);
  obj.scale.setScalar(p.s);
}

/**
 * The nearest equivalent of a turn value to where it is going: `flip`
 * repeats every 2 half turns, `grab` every full turn (2π). A drag's landing
 * may aim at any whole turn and only folds back into range when it
 * completes; a move that cuts it short starts from here instead, so it never
 * unwinds the extra turns. No visible change: the pose is the same.
 */
export function nearestTurn(value: number, target: number, period: number): number {
  return value - period * Math.round((value - target) / period);
}
