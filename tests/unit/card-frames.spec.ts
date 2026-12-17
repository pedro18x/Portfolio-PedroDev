import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { artSrc, cards } from "../../lib/cards";
import { indexPrint } from "../../lib/pack/card-frames";

for (const path of ["/art/cover-fan.mp4", ...cards.map((card) => artSrc(card.artAsset).mp4)]) {
  test(`the touch animation in ${path} has all eight seconds of frames`, () => {
    const data = Uint8Array.from(readFileSync("public" + path)).buffer;
    const { config, samples } = indexPrint(data);
    expect(config.codec).toMatch(/^avc1\.[a-f0-9]{6}$/);
    expect(samples).toHaveLength(240);
    const order = samples.map((s) => s.tick).sort((a, b) => a - b);
    expect(order).toEqual(Array.from({ length: 240 }, (_, i) => i + order[0]));
    expect(samples.every((s) => s.bytes.length > 0)).toBe(true);
    expect(() => indexPrint(data.slice(0, -8))).toThrow();
  });
}
