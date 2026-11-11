/**
 * The images the sealed pack needs before it can be shown: the two prints,
 * the thumb's overlay and each card's small poster for the fan on its cover.
 * Requested once, all together, as soon as the page's own code runs (the
 * scene's code downloads alongside), so none of them waits in line behind
 * another or behind the scene. Phones get the prints at their canvas's width.
 * No three.js here: this runs in the first load.
 */
import { artSrc, cards } from "@/lib/cards";
import { MOBILE_MAX_WIDTH } from "./tunables";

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
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

let pending: Promise<FirstImages> | null = null;

export function requestFirstImages(): Promise<FirstImages> {
  pending ??= (() => {
    const m = window.innerWidth < MOBILE_MAX_WIDTH ? "-m" : "";
    return Promise.all([
      image(`/pack-print-front${m}.webp`),
      image(`/pack-print-back${m}.webp`),
      image("/pack-print-front-over.webp"),
      Promise.all(cards.map((c) => image(artSrc(c.artAsset).cover))),
    ]).then(([print, backPrint, over, covers]) => ({ print, backPrint, over, covers }));
  })();
  return pending;
}
