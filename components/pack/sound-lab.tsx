"use client";

import { useEffect, useState } from "react";
import type { CueName, PackName } from "uisfx";
import { putAwayMarks } from "@/lib/pack/put-away";
import {
  currentSoundPack,
  MOMENTS,
  momentCue,
  playMoment,
  previewOpening,
  setMomentCue,
  setSoundPack,
  SOUND_PACKS,
  soundEnabled,
  unlockSound,
  type Moment,
} from "@/lib/pack/sound";

const ORDER: Moment[] = ["grip", "tick", "seal", "rise", "fan", "release"];

/**
 * Development only: audition contenders for the sounds under review. A
 * click on a cue plays it and makes it the page's choice (written to the
 * URL as `?cue=`), the pack row switches the whole timbre, and "In sequence"
 * plays the whole opening score, then the put-away, with the real gaps.
 * Mounted behind `?soundlab=1`; never ships.
 */
export function SoundLab() {
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [pack, setPack] = useState<PackName>(currentSoundPack);
  const [on, setOn] = useState(true);
  // Client only: the server never renders the lab, so it appears after hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const id = setInterval(() => setOn(soundEnabled()), 500);
    return () => clearInterval(id);
  }, []);

  const hear = (m: Moment, cue: CueName) => {
    unlockSound();
    setMomentCue(m, cue);
    playMoment(m, cue);
    refresh();
  };
  const sequence = () => {
    unlockSound();
    previewOpening(putAwayMarks());
  };
  const share = () => {
    void navigator.clipboard?.writeText(window.location.href);
  };

  if (!mounted) return null;
  return (
    <div
      className="pointer-events-auto fixed bottom-4 left-4 z-50 flex w-[min(92vw,560px)] flex-col gap-3 rounded-md border border-[#dfe3dd] bg-[#f7f8f3]/95 p-3 font-mono text-[11px] text-[#272a29] shadow"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="uppercase tracking-[0.14em] text-[#737773]">Sound lab</span>
        <span className="flex items-center gap-3">
          {!on && <span className="text-[#b0413e]">Sound is off (toggle top right)</span>}
          <button type="button" className="underline" onClick={sequence}>
            In sequence
          </button>
          <button type="button" className="underline" onClick={share}>
            Copy URL
          </button>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-[#737773]">pack</span>
        {SOUND_PACKS.map((p) => (
          <button
            key={p}
            type="button"
            className={`rounded px-1.5 py-0.5 ${p === pack ? "bg-[#272a29] text-[#f7f8f3]" : "bg-[#e6e9e3]"}`}
            onClick={() => {
              unlockSound();
              setSoundPack(p);
              setPack(p);
              playMoment("seal");
            }}
          >
            {p}
          </button>
        ))}
      </div>
      {ORDER.map((m) => {
        const spec = MOMENTS[m];
        const chosen = momentCue(m);
        return (
          <div key={m} className="flex flex-col gap-1">
            <div>
              <span className="uppercase tracking-[0.14em]">{spec.label}</span>
              <span className="text-[#737773]">: {spec.when}</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {spec.candidates.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`rounded px-1.5 py-0.5 ${c === chosen ? "bg-[#272a29] text-[#f7f8f3]" : "bg-[#e6e9e3]"}`}
                  onClick={() => hear(m, c)}
                >
                  {c}
                  {c === spec.hit.cue ? " *" : ""}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <div className="text-[#737773]">
        * the current default. The choice sticks for this page and its URL.
      </div>
    </div>
  );
}
