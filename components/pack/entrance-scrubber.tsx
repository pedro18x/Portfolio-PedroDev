"use client";

import { useEffect, useState } from "react";

/**
 * Development only: a timeline scrubber for the opening scene. Reads the
 * hook the choreographer exposes (`window.__packEntrance`) and never ships:
 * the experience mounts it only outside production, behind `?debug=entrance`.
 */
export function EntranceScrubber() {
  const [api, setApi] = useState<Window["__packEntrance"] | null>(null);
  const [t, setT] = useState(0);
  const [rate, setRate] = useState(1);
  useEffect(() => {
    const id = setInterval(() => {
      const a = window.__packEntrance;
      if (a && a !== api) setApi(a);
      if (a) setT(a.time());
    }, 100);
    return () => clearInterval(id);
  }, [api]);
  if (!api) return null;
  const beats = Object.entries(api.beats);
  return (
    <div
      className="pointer-events-auto fixed bottom-4 left-4 z-50 flex w-[min(92vw,560px)] flex-col gap-2 rounded-md border border-[#dfe3dd] bg-[#f7f8f3]/95 p-3 font-mono text-[11px] text-[#272a29] shadow"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        <span className="w-14 tabular-nums">{t.toFixed(2)} s</span>
        <input
          type="range"
          min={0}
          max={api.duration}
          step={0.005}
          value={t}
          onChange={(e) => {
            const v = Number(e.currentTarget.value);
            setT(v);
            api.seek(v);
          }}
          className="flex-1"
        />
        <button type="button" onClick={() => api.play()} className="px-1 underline">
          play
        </button>
        <button type="button" onClick={() => api.pause()} className="px-1 underline">
          pause
        </button>
        <select
          value={rate}
          onChange={(e) => {
            const r = Number(e.currentTarget.value);
            setRate(r);
            api.rate(r);
          }}
        >
          {[0.1, 0.25, 0.5, 1].map((r) => (
            <option key={r} value={r}>
              {r}×
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-1">
        {beats.map(([name, at]) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              api.seek(at);
              setT(at);
            }}
            className="rounded border border-[#dfe3dd] px-1.5 py-0.5"
          >
            {name} {at.toFixed(2)}
          </button>
        ))}
      </div>
    </div>
  );
}
