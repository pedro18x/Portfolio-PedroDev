"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { artSrc, cards, reverseScene } from "@/lib/cards";
import { requestFirstImages } from "@/lib/pack/first-images";
import { lowPowerDevice, textureDpr } from "@/lib/pack/layout";
import type { GithubSnapshot } from "@/lib/pack/github-card";
import {
  drawArtMask,
  drawBackScene,
  drawCardBack,
  drawCardFront,
  drawFinishMasks,
  drawPouch,
  loadFonts,
  pouchAlpha,
} from "@/lib/pack/textures";

/** What the sealed pack needs before it may be seen: its own print (the fan on its cover prints every card's small poster). */
export interface PouchTextures {
  map: THREE.CanvasTexture;
  /** Height (R), roughness (G), metalness (B). */
  surface: THREE.CanvasTexture;
  /** Holographic film strength (R) and thickness (G). */
  film: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  backSurface: THREE.CanvasTexture;
  backFilm: THREE.CanvasTexture;
  /** The film's outline: the crimp teeth are cut (G), shared by every sheet. */
  alpha: THREE.CanvasTexture;
}

/** Everything the cards need; drawn after the pack is on stage, a card at a time. */
export interface CardTextures {
  /** One looping, muted video per card (may still be loading). */
  videos: THREE.VideoTexture[];
  /** The poster frame of each video: the art until the video has a frame. */
  posters: (THREE.Texture | null)[];
  /** White where the art shows through the front; the art plane's alpha map. */
  artMasks: THREE.CanvasTexture[];
  fronts: THREE.CanvasTexture[];
  backs: THREE.CanvasTexture[];
  /** The On GitHub reverse with the earlier half year; null on every other card. */
  backsEarlier: (THREE.CanvasTexture | null)[];
  blanks: THREE.CanvasTexture[];
  /** The Interests reverse's kite, its sail; null if it never loads. */
  kite: THREE.Texture | null;
  masks: {
    metal: THREE.CanvasTexture;
    rough: THREE.CanvasTexture;
    irid: THREE.CanvasTexture;
    bump: THREE.CanvasTexture | null;
    thickness: THREE.CanvasTexture | null;
    foil: THREE.CanvasTexture | null;
    emboss: THREE.CanvasTexture | null;
    clearcoat: THREE.CanvasTexture | null;
  }[];
}

export interface PackTextures {
  pouch: PouchTextures | null;
  cards: CardTextures | null;
}

/**
 * Yield to the browser between heavy canvas draws: at most one a frame, and
 * only once that frame is on screen. Where there is no requestIdleCallback
 * (Safari, so every iPhone) the draws used to run back to back on a zero
 * timeout, the whole stage in one burst as the pack landed. The timeout
 * keeps a tab that stopped drawing frames from waiting for ever.
 */
const idle = () =>
  new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(() => {
      if ("requestIdleCallback" in window)
        (window as Window).requestIdleCallback(finish, { timeout: 120 });
      else setTimeout(finish, 0);
    });
    setTimeout(finish, 400);
  });

/**
 * The screen's refresh period in ms, from the gaps in a short run of frames.
 * A busy frame only ever makes a gap longer, so the period is near the
 * shortest; the lower quartile keeps one stray short gap from deciding it.
 * Infinity if no frames come (a background tab).
 */
const refreshPeriod = () =>
  new Promise<number>((resolve) => {
    const gaps: number[] = [];
    let last = 0;
    const done = () => {
      gaps.sort((x, y) => x - y);
      resolve(gaps.length ? gaps[Math.floor(gaps.length / 4)] : Infinity);
    };
    const tick = (now: number) => {
      if (last) gaps.push(now - last);
      last = now;
      if (gaps.length < 24) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
    setTimeout(done, 1500);
  });

/**
 * Draws the canvas textures in two stages. The pouch print comes first and
 * is uploaded to the GPU straight away, so the pack can be revealed as soon
 * as its skin is real. The cards (five fronts, reverses, masks, the videos)
 * follow one card per idle slot: they stay hidden inside the pack until the
 * visitor opens it, so nothing waits for them.
 */
export function usePackTextures(
  github: GithubSnapshot | null,
  /** False while the pack is entering: the cards' textures wait so the entrance keeps its frames. */
  cardsMayDraw: boolean,
): PackTextures {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const [pouch, setPouch] = useState<PouchTextures | null>(null);
  const [cardTex, setCardTex] = useState<CardTextures | null>(null);
  const mayDraw = useRef(cardsMayDraw);
  mayDraw.current = cardsMayDraw;

  useEffect(() => {
    let alive = true;
    let pouchMade: PouchTextures | null = null;
    let cardsMade: CardTextures | null = null;
    const untilCardsMayDraw = () =>
      new Promise<void>((resolve) => {
        const check = () => (mayDraw.current || !alive ? resolve() : setTimeout(check, 80));
        check();
      });
    const dpr = textureDpr();
    const aniso = gl.capabilities.getMaxAnisotropy();
    const wrap = (c: HTMLCanvasElement, srgb = true) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = Math.min(8, aniso);
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    };
    const period = refreshPeriod();
    const image = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
    (async () => {
      // Stage one: the pack's skin, drawn and uploaded before anything else.
      // Its images were requested together when the page's code ran (the
      // prints, the thumb's overlay, the fan's small posters); the fonts come
      // with them.
      const [fonts, first] = await Promise.all([loadFonts(), requestFirstImages()]);
      if (!alive) return;
      const front = drawPouch(fonts, dpr, true, first.covers, first.print, first.over);
      const back = drawPouch(fonts, dpr, false, [], first.backPrint);
      pouchMade = {
        map: wrap(front.map),
        surface: wrap(front.surface, false),
        film: wrap(front.film, false),
        backMap: wrap(back.map),
        backSurface: wrap(back.surface, false),
        backFilm: wrap(back.film, false),
        alpha: wrap(pouchAlpha(), false),
      };
      for (const t of Object.values(pouchMade)) gl.initTexture(t);
      setPouch(pouchMade);
      invalidate();

      // Stage two: the cards, once the entrance is over, one texture per idle
      // slot, each uploaded as it is drawn so no single frame pays for all of them.
      // Each card shows its poster until its loop has a frame. The faces do not
      // wait for the full posters: on a slow connection those took 25 s more,
      // and a pack opened meanwhile dealt blank cards. The art starts on the
      // small poster the pack's cover already loaded (the same picture at
      // 420 x 525) and sharpens in place when the full one lands.
      await untilCardsMayDraw();
      const fullPosters = cards.map((c) => image(artSrc(c.artAsset).poster));
      const small = dpr <= 1.5 ? "-m" : "";
      const scenes = cards.map((c) => image(`${reverseScene(c)}${small}.webp`));
      const kiteSail = image("/backs/kite.webp");
      await idle();
      if (!alive) return;
      const fronts: THREE.CanvasTexture[] = [];
      const backs: THREE.CanvasTexture[] = [];
      const backsEarlier: (THREE.CanvasTexture | null)[] = [];
      const blanks: THREE.CanvasTexture[] = [];
      const artMasks: THREE.CanvasTexture[] = [];
      const masks: CardTextures["masks"] = [];
      const made = (t: THREE.CanvasTexture) => {
        gl.initTexture(t);
        return t;
      };
      const bail = () => {
        [...fronts, ...backs, ...new Set(blanks), ...artMasks].forEach((t) => t.dispose());
        backsEarlier.forEach((t) => t?.dispose());
        masks.forEach((mm) => Object.values(mm).forEach((t) => t?.dispose()));
      };
      // The blank reverse (the clean sheet that flies into the camera as a
      // card becomes a page) reads nothing from its card: one sheet serves all
      // five, drawn and uploaded once (about 12 MB of GPU memory each at 2x).
      const blank = made(wrap(drawCardBack(cards[0], fonts, dpr, true)));
      blanks.push(blank);
      await idle();
      if (!alive) return bail();
      // A reverse prints its text and its action at once; its scene lands in
      // the same canvas when it has loaded, so a slow connection waits for
      // the words alone.
      const reverse = async (c: (typeof cards)[number], range: 0 | 1 = 0) => {
        const loading = scenes[cards.indexOf(c)];
        const ready = await Promise.race([
          loading,
          new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 40)),
        ]);
        const face = drawCardBack(c, fonts, dpr, false, github, range);
        drawBackScene(face, c, fonts, ready ?? null);
        const t = made(wrap(face));
        if (ready === undefined)
          loading.then((img) => {
            if (!alive || !img) return;
            drawBackScene(face, c, fonts, img);
            t.needsUpdate = true;
            invalidate();
          });
        return t;
      };
      for (const c of cards) {
        fronts.push(made(wrap(drawCardFront(c, fonts, dpr))));
        await idle();
        if (!alive) return bail();
        backs.push(await reverse(c));
        await idle();
        if (!alive) return bail();
        backsEarlier.push(c.id === "github" && github ? await reverse(c, 1) : null);
        if (c !== cards[0]) blanks.push(blank);
        artMasks.push(wrap(drawArtMask(c), false));
        const m = drawFinishMasks(c);
        masks.push({
          metal: wrap(m.metal, false),
          rough: wrap(m.rough, false),
          irid: wrap(m.irid, false),
          bump: m.bump ? wrap(m.bump, false) : null,
          thickness: m.thickness ? wrap(m.thickness, false) : null,
          foil: m.foil ? wrap(m.foil, false) : null,
          emboss: m.emboss ? wrap(m.emboss, false) : null,
          clearcoat: m.clearcoat ? wrap(m.clearcoat, false) : null,
        });
        await idle();
        if (!alive) return bail();
      }
      const sail = await kiteSail;
      if (!alive) return bail();
      const kite = sail ? new THREE.Texture(sail) : null;
      if (kite) {
        kite.colorSpace = THREE.SRGBColorSpace;
        kite.anisotropy = Math.min(8, aniso);
        kite.needsUpdate = true;
        gl.initTexture(kite);
      }
      // The scene samples each video once per screen refresh. A loop plays
      // evenly when every frame is held for two refreshes; at one refresh a
      // frame, a video whose clock sits near the screen's skips and doubles
      // frames. So the 60 fps cut goes to screens of 100 Hz and up, and the
      // 30 fps one to the rest and to phones (five decoders run at once).
      // Preview switch: ?loops=30 or ?loops=60 forces one cut, to compare them.
      const forced = new URLSearchParams(window.location.search).get("loops");
      const quick = (await period) < 10 && !window.matchMedia("(pointer: coarse)").matches;
      if (!alive) {
        kite?.dispose();
        return bail();
      }
      const fast = forced === "60" || (forced !== "30" && quick);
      const videos = cards.map((c) => {
        const el = document.createElement("video");
        const src = artSrc(c.artAsset);
        // VP9 first: H.264 re-renders every edge that moved when the loop
        // restarts at its keyframe, a tick once a lap; VP9 adds none there.
        for (const [type, url] of [
          ["video/webm", fast ? src.webmFast : src.webm],
          ["video/mp4", src.mp4],
        ] as const) {
          const source = document.createElement("source");
          source.type = type;
          source.src = url;
          el.appendChild(source);
        }
        el.poster = src.poster;
        el.muted = true;
        el.loop = true;
        el.playsInline = true;
        // A phone fetches each loop as it starts (the scene starts them one
        // after another): five at once are 8 MB and five decoders in the
        // moment the pack lands.
        el.preload = lowPowerDevice() ? "none" : "auto";
        el.crossOrigin = "anonymous";
        const t = new THREE.VideoTexture(el);
        t.colorSpace = THREE.SRGBColorSpace;
        // The art is a print's grain: shrunk without mipmaps (in the fan on
        // the pack, in the hand on a phone) it sparkles as the card moves.
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 8;
        return t;
      });
      if (process.env.NODE_ENV !== "production") {
        (window as unknown as { __packVideos?: HTMLVideoElement[] }).__packVideos = videos.map(
          (t) => t.image as HTMLVideoElement,
        );
      }
      const posterTexture = (img: HTMLImageElement) => {
        const t = new THREE.Texture(img);
        t.colorSpace = THREE.SRGBColorSpace;
        t.minFilter = THREE.LinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        t.needsUpdate = true;
        return t;
      };
      const posters = first.covers.map((img) => (img ? posterTexture(img) : null));
      // The full poster replaces the small one inside the same texture, so a
      // card already showing it sharpens without its material changing hands.
      // Freed first: the GPU copy was sized for the small one.
      fullPosters.forEach((loading, i) =>
        loading.then((img) => {
          const t = posters[i];
          if (!alive || !img || !t) return;
          t.dispose();
          t.image = img;
          t.needsUpdate = true;
          invalidate();
        }),
      );
      cardsMade = {
        videos,
        posters,
        artMasks,
        fronts,
        backs,
        backsEarlier,
        blanks,
        kite,
        masks,
      };
      if (process.env.NODE_ENV !== "production") {
        (window as unknown as { __packTex?: unknown }).__packTex = cardsMade;
      }
      setCardTex(cardsMade);
      invalidate();
    })();
    return () => {
      alive = false;
      if (pouchMade) Object.values(pouchMade).forEach((t) => t.dispose());
      if (cardsMade) {
        cardsMade.videos.forEach((t) => {
          const el = t.image as HTMLVideoElement;
          el.pause();
          el.replaceChildren();
          el.load();
          t.dispose();
        });
        cardsMade.posters.forEach((t) => t?.dispose());
        cardsMade.artMasks.forEach((t) => t.dispose());
        cardsMade.masks.forEach((m) => Object.values(m).forEach((t) => t?.dispose()));
        [...cardsMade.fronts, ...cardsMade.backs, ...new Set(cardsMade.blanks)].forEach((t) =>
          t.dispose(),
        );
        cardsMade.backsEarlier.forEach((t) => t?.dispose());
        cardsMade.kite?.dispose();
      }
    };
  }, [gl, invalidate, github]);

  return { pouch, cards: cardTex };
}
