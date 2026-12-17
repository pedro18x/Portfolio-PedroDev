/**
 * The images the sealed pack needs before it can be shown: the two prints,
 * the thumb's overlay and each card's small poster for the fan on its cover.
 * Requested once, all together, as soon as the page's own code runs (the
 * scene's code downloads alongside), so none of them waits in line behind
 * another or behind the scene. The prints come at the canvas's density: the
 * 1050 × 1500 "-m" set serves every canvas drawn at 1.5x or less (phones,
 * 1x desktops), the full set only 2x screens.
 * No three.js here: this runs in the first load.
 */
import { artSrc, cards } from "@/lib/cards";
import { textureDpr } from "./layout";

export interface FirstImages {
  print: HTMLImageElement | null;
  backPrint: HTMLImageElement | null;
  over: HTMLImageElement | null;
  /** In card order; null where one failed (its panel prints flat). */
  covers: (HTMLImageElement | null)[];
}

const image = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    // A stalled wrapper or cover request must not hold a card link on the
    // loading fan forever. Use the same print fallback as a failed request.
    const finish = (result: HTMLImageElement | null) => {
      clearTimeout(deadline);
      img.onload = img.onerror = null;
      resolve(result);
    };
    const deadline = setTimeout(() => finish(null), 5000);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });

let pending: Promise<FirstImages> | null = null;

export function requestFirstImages(): Promise<FirstImages> {
  pending ??= (() => {
    const m = textureDpr() <= 1.5 ? "-m" : "";
    return Promise.all([
      image(`/pack-print-front${m}.webp`),
      image(`/pack-print-back${m}.webp`),
      image("/pack-print-front-over.webp"),
      Promise.all(cards.map((c) => image(artSrc(c.artAsset)[m ? "small" : "cover"]))),
    ]).then(([print, backPrint, over, covers]) => ({ print, backPrint, over, covers }));
  })();
  return pending;
}
