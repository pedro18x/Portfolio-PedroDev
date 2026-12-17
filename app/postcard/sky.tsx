import { useLayoutEffect, useRef, type PointerEvent } from "react";
import { distance, heart, inkPath, openSky, type Flight, type Point } from "@/lib/pack/flight";

const home = { x: 724, y: 240 };
const hand = "M146 856";
const breezy = hand + "C224 820 559 527 433 415C294 291 273 595 515 490Q641 435 724 240";
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// The end of the line moves with the pen. Once released, let out enough
// string to lift the kite clear of the last mark.
function sailAt(svg: SVGSVGElement, p: Point, lift: number, bank = 0, landing = p) {
  const side = landing.x >= p.x ? 1 : -1;
  const x = p.x + (landing.x - p.x) * lift;
  const y = p.y + (landing.y - p.y) * lift;
  const dx = clamp(x, 52, 956) - p.x,
    dy = clamp(y, 64, 1016) - p.y;
  svg
    .querySelector("[data-lead]")!
    .setAttribute("d", `M${p.x} ${p.y}q${dx * 0.67} ${dy * 0.14 + 22 * lift} ${dx} ${dy}`);
  svg
    .querySelector("[data-sail]")!
    .setAttribute(
      "transform",
      `translate(${p.x + dx} ${p.y + dy}) rotate(${16 + side * lift * 11 + bank}) scale(${0.72 + lift * 0.39})`,
    );
}

function showPrint(svg: SVGSVGElement, lines: Flight) {
  svg.querySelector("[data-ink]")!.setAttribute("d", lines.map(inkPath).join(""));
  const start = lines[0]?.[0];
  svg
    .querySelector("[data-string]")!
    .setAttribute(
      "d",
      start
        ? `${hand}Q${146 + (start.x - 146) * 0.64 + Math.min(70, Math.abs(start.y - 856) * 0.15)} ${856 + (start.y - 856) * 0.39} ${start.x} ${start.y}`
        : breezy,
    );
  if (!start) {
    svg.querySelector("[data-lead]")!.setAttribute("d", "");
    svg
      .querySelector("[data-sail]")!
      .setAttribute("transform", `translate(${home.x} ${home.y}) rotate(26) scale(1.32)`);
  }
}

// Follow the actual ink curve at a constant speed with soft starts and stops.
// Between separate pen strokes the kite travels without leaving a mark.
function replay(svg: SVGSVGElement, lines: Flight, done: () => void) {
  const ink = svg.querySelector<SVGPathElement>("[data-ink]")!;
  const measure = svg.querySelector<SVGPathElement>("[data-measure]")!;
  let total = 0;
  const parts = lines.map((line, i) => {
    const d = inkPath(line);
    measure.setAttribute("d", d);
    const from = i ? lines[i - 1][lines[i - 1].length - 1] : line[0];
    const travel = Math.min(160, distance(from, line[0]));
    const start = total + travel;
    const length = measure.getTotalLength();
    total = start + length;
    return { d, start, length, end: total, from, to: line[0], travel };
  });
  let id = 0,
    current = -1;
  const start = performance.now();
  const duration = clamp(total * 1.15, 1000, 4300);
  function fly(now: number) {
    const t = clamp((now - start) / duration, 0, 1);
    const pos = Math.min(total, total * (t - 0.052 * Math.sin(2 * Math.PI * t)));
    const i = parts.findIndex((part) => part.end >= pos);
    const part = parts[i];
    const progress = pos - part.start;
    if (current !== i) {
      current = i;
      measure.setAttribute("d", part.d);
      ink.setAttribute(
        "d",
        parts
          .slice(0, i)
          .map((p) => p.d)
          .join(""),
      );
    }
    let tip: Point;
    if (progress < 0) {
      const r = 1 + progress / part.travel;
      tip = {
        x: part.from.x + (part.to.x - part.from.x) * r,
        y: part.from.y + (part.to.y - part.from.y) * r,
      };
    } else tip = measure.getPointAtLength(progress);
    measure.style.strokeDasharray = Math.max(0, progress) + " " + (part.length + 1);
    const before = measure.getPointAtLength(Math.max(0, progress - 16));
    sailAt(svg, tip, 0, clamp(tip.x - before.x, -16, 16));
    if (t < 1) id = requestAnimationFrame(fly);
    else done();
  }
  fly(start);
  return () => cancelAnimationFrame(id);
}

export function Sky({
  lines,
  playing,
  readOnly,
  onStroke,
  onEnd,
}: {
  lines: Flight;
  playing: boolean;
  readOnly: boolean;
  onStroke: (line: Point[]) => void;
  onEnd: () => void;
}) {
  const paper = useRef<SVGSVGElement>(null);
  const pen = useRef<{ id: number; points: Point[]; rect: DOMRect } | null>(null);
  useLayoutEffect(() => {
    const svg = paper.current!;
    showPrint(svg, lines);
    if (!lines.length) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (playing && !motion.matches) {
      const stop = replay(svg, lines, onEnd);
      return () => {
        stop();
        const measure = svg.querySelector<SVGPathElement>("[data-measure]")!;
        measure.setAttribute("d", "");
        measure.style.strokeDasharray = "";
      };
    }
    if (playing) onEnd();
    const last = lines[lines.length - 1],
      tip = last[last.length - 1];
    const landing = openSky(lines, tip);
    if (motion.matches) return sailAt(svg, tip, 1, 0, landing);
    let id = 0;
    const start = performance.now();
    const lift = (now: number) => {
      if (pen.current) return;
      const t = clamp((now - start) / 740, 0, 1);
      sailAt(
        svg,
        tip,
        (1 - Math.cos(Math.PI * (1 - (1 - t) ** 2))) / 2,
        14 * Math.sin(Math.PI * t),
        landing,
      );
      if (t < 1) id = requestAnimationFrame(lift);
    };
    id = requestAnimationFrame(lift);
    return () => cancelAnimationFrame(id);
  }, [lines, playing, onEnd]);

  function point(e: PointerEvent, rect: DOMRect) {
    return {
      x: Math.round(clamp(((e.clientX - rect.left) * 1008) / rect.width, 6, 1002)),
      y: Math.round(clamp(((e.clientY - rect.top) * 1100) / rect.height, 6, 1094)),
    };
  }

  function begin(e: PointerEvent<SVGSVGElement>) {
    if (readOnly || pen.current || e.button !== 0 || !e.isPrimary) return;
    if (playing) onEnd();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Touch browsers can clear :active as soon as the finger moves.
    e.currentTarget.dataset.drawing = "";
    const rect = e.currentTarget.getBoundingClientRect();
    pen.current = { id: e.pointerId, points: [point(e, rect)], rect };
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const drag = pen.current;
    if (!drag || e.pointerId !== drag.id) return;
    const p = point(e, drag.rect),
      prev = drag.points[drag.points.length - 1];
    if (distance(p, prev) < (drag.points.length === 1 ? 10 : 4)) return;
    drag.points.push(p);
    if (drag.points.length > 1000) drag.points = drag.points.filter((_, i) => i % 2 === 0);
    showPrint(e.currentTarget, [...lines, drag.points]);
    sailAt(e.currentTarget, p, 0, clamp((p.x - prev.x) * 0.9, -22, 22));
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    const drag = pen.current;
    if (!drag || drag.id !== e.pointerId) return;
    if (e.type === "pointerup") move(e);
    pen.current = null;
    delete e.currentTarget.dataset.drawing;
    if (e.type !== "pointerup") {
      showPrint(e.currentTarget, lines);
      const last = lines[lines.length - 1];
      if (last)
        sailAt(e.currentTarget, last[last.length - 1], 1, 0, openSky(lines, last[last.length - 1]));
      return;
    }
    const p = drag.points[0];
    onStroke(
      drag.points.length === 1
        ? heart(clamp(p.x, 90, 918), clamp(p.y, 90, 1010), 4.5)
        : drag.points,
    );
  }

  return (
    <svg
      ref={paper}
      viewBox="0 0 1008 1100"
      role="img"
      aria-label={
        lines.length
          ? "A kite traces a drawing over Pedro and the lighthouse."
          : "Pedro flies a yellow kite over the bay. Drag to draw, or tap for a small heart."
      }
      className="flight-paper"
      data-locked={readOnly || undefined}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={finish}
      onLostPointerCapture={finish}
      onPointerCancel={finish}
    >
      <defs>
        <linearGradient id="sea-fade">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.17" stopColor="white" />
        </linearGradient>
        <mask id="shore">
          <rect x="456" y="396" width="552" height="704" fill="url(#sea-fade)" />
        </mask>
        <g id="flight-ink">
          <path data-ink="" />
          <path data-measure="" />
        </g>
      </defs>
      <image y="396" href="/kite/coast.webp" width="552" height="704" preserveAspectRatio="none" />
      <image
        x="456"
        y="396"
        href="/kite/beacon.webp"
        width="552"
        height="704"
        preserveAspectRatio="none"
        mask="url(#shore)"
      />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" stroke="#53204e">
        <path data-string="" strokeWidth="3.3" d={breezy} />
        <path data-lead="" strokeWidth="3.3" />
        <use href="#flight-ink" stroke="#f9faf3" strokeWidth="12" opacity="0.8" />
        <use href="#flight-ink" strokeWidth="7.5" />
      </g>
      <g data-sail="" transform="translate(724 240) rotate(26) scale(1.32)">
        <path
          d="M0 112C4 149 83 133 104 177S96 211 132 237"
          stroke="#53204e"
          strokeWidth="2.6"
          fill="none"
        />
        {[
          "translate(30 140) rotate(-67)",
          "translate(87 157) rotate(-54) scale(.84)",
          "translate(113 213) rotate(-14) scale(.72)",
        ].map((t) => (
          <g key={t} transform={t}>
            <path d="M0 0L-15 -8L-12 0L-17 7L-1 2L18 9L14 1L17 -7Z" fill="#4f244f" />
            <path d="M-3 -2L1 -2L4 3L-1 3Z" fill="#ffda27" />
          </g>
        ))}
        <image href="/backs/kite.webp" x="-61" y="-45" width="122" height="167" />
      </g>
    </svg>
  );
}
