import { expect, test } from "@playwright/test";
import type { CueName } from "uisfx";
import {
  CUE_LOUDNESS,
  gainFor,
  MASTER,
  MIX,
  riffleRate,
  type Hit,
} from "../../lib/pack/sound-levels";

type Samples = ArrayLike<number>;

/** One biquad over a signal (48 kHz coefficients below). */
function biquad(x: Samples, b: number[], a: number[]): Float64Array {
  const y = new Float64Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    [x2, x1, y2, y1] = [x1, x[i], y1, v];
    y[i] = v;
  }
  return y;
}
/** BS.1770 K-weighting. */
const weigh = (x: Samples) =>
  biquad(
    biquad(
      x,
      [1.53512485958697, -2.69169618940638, 1.19839281085285],
      [1, -1.69065929318241, 0.73248077421585],
    ),
    [1, -2, 1],
    [1, -1.99004745483398, 0.99007225036621],
  );

/** The loudest 100 ms of a cue at full gain, in LUFS. */
async function measure(cue: CueName): Promise<number> {
  const { createRecipe, renderRecipe } = await import("uisfx");
  const s = renderRecipe(createRecipe("zen", cue), 48000);
  const pad = (x: Float32Array) => {
    const out = new Float64Array(x.length + 4800);
    out.set(x);
    return out;
  };
  const [l, r] = [weigh(pad(s.left)), weigh(pad(s.right))];
  let top = 0;
  for (let from = 0; from < l.length; from += 240) {
    let e = 0;
    for (let i = from; i < Math.min(from + 4800, l.length); i++) e += l[i] ** 2 + r[i] ** 2;
    top = Math.max(top, e / 4800);
  }
  return -0.691 + 10 * Math.log10(top);
}

const hits: [string, Hit][] = Object.entries(MIX);

test.describe("the sound mix", () => {
  test("every cue's written loudness is the one the library renders", async () => {
    for (const [cue, written] of Object.entries(CUE_LOUDNESS)) {
      const measured = await measure(cue as CueName);
      expect(Math.abs(measured - written), `${cue}: ${measured.toFixed(1)}`).toBeLessThan(0.3);
    }
  });

  test("every hit is measured and reaches its level without clipping at full gain", () => {
    for (const [name, h] of hits) {
      const gain = gainFor(h.cue, h.lufs);
      expect(gain, name).toBeDefined();
      const lands = CUE_LOUDNESS[h.cue]! + 20 * Math.log10(MASTER * gain!);
      expect(Math.abs(lands - h.lufs), name).toBeLessThan(0.3);
    }
  });

  test("the order of loudness is the order of meaning", () => {
    const loudest = Math.max(...hits.map(([, h]) => h.lufs));
    expect(MIX.seal.lufs).toBe(loudest);
    // One row of buttons, one level.
    expect(MIX.step.lufs).toBe(MIX.turn.lufs);
    // A repeat is under what it repeats; an error is under a success.
    expect(MIX.step.lufs).toBeLessThan(MIX.pick.lufs);
    expect(MIX.fan.lufs).toBeLessThan(MIX.pick.lufs);
    expect(MIX.browse.lufs).toBeLessThan(MIX.step.lufs);
    expect(MIX.pageSwap.lufs).toBeLessThan(MIX.expand.lufs);
    expect(MIX.error.lufs).toBeLessThan(MIX.sent.lufs);
    expect(MIX.miss.lufs).toBeLessThan(MIX.tile.lufs);
  });

  test("the riffle rises as the cards land and falls as they gather", () => {
    const up = [0, 1, 2, 3, 4].map((i) => riffleRate(i, 5, true));
    const down = [0, 1, 2, 3, 4].map((i) => riffleRate(i, 5, false));
    expect([...up].sort((a, b) => a - b)).toEqual(up);
    expect(down).toEqual([...up].reverse());
  });
});
