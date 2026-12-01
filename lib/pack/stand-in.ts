import * as THREE from "three";

/**
 * One white pixel for every slot a print or a mask will fill. Which maps a
 * material has decides its shader program: with none until the prints
 * landed, every material was linked twice, and the second link came with
 * the prints, a few seconds in. A pack opened by then (a phone is still
 * drawing them) froze mid-opening while the driver linked them. With the
 * stand-ins the first, background link is the only one, done before the
 * scene is first drawn; a white pixel multiplies every value by one, so
 * nothing looks different.
 */
let made: { print: THREE.DataTexture; mask: THREE.DataTexture } | null = null;

export function standIn(): { print: THREE.DataTexture; mask: THREE.DataTexture } {
  if (made) return made;
  const pixel = (srgb: boolean) => {
    const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  made = { print: pixel(true), mask: pixel(false) };
  return made;
}
