"use client";

import Link from "next/link";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Heart, PenLine, RotateCcw, SkipForward, Undo2 } from "lucide-react";
import { Identity } from "@/components/pack/collection-tools";
import { ShareLink } from "@/components/pack/share-link";
import {
  addStroke,
  decodeFlight,
  encodeFlight,
  heart,
  MAX_STROKES,
  type Flight,
  type Point,
} from "@/lib/pack/flight";
import { Sky } from "./sky";

export function Postcard() {
  const [lines, setLines] = useState<Flight>([]);
  const [received, setReceived] = useState(false);
  const [still, setStill] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  const endReplay = useCallback(() => setPlaying(false), []);
  const actions = useRef<HTMLDivElement>(null);
  const empty = !lines.length;
  const full = lines.length === MAX_STROKES;

  useLayoutEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function readPreference() {
      setStill(motion.matches);
      if (motion.matches) setPlaying(false);
    }
    function readLink() {
      const code = location.hash.slice(1);
      const drawing = decodeFlight(code);
      setLines(drawing || []);
      setReceived(!!drawing);
      setPlaying(!!drawing && !motion.matches);
      setNotice(code && !drawing ? "Incomplete link. Draw your own flight." : "");
    }
    readPreference();
    motion.addEventListener("change", readPreference);
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => {
      motion.removeEventListener("change", readPreference);
      window.removeEventListener("hashchange", readLink);
    };
  }, []);

  function draw(stroke: Point[], play = false) {
    setLines(addStroke(lines, stroke));
    setNotice("");
    setPlaying(play && !still);
  }

  function fresh() {
    if (received) history.replaceState(history.state, "", "/postcard");
    setLines([]);
    setReceived(false);
    setPlaying(false);
    setNotice("");
    requestAnimationFrame(() =>
      actions.current?.querySelector("button")?.focus({ preventScroll: true }),
    );
  }

  return (
    <main className="postcard">
      <header>
        <Identity />
        <Link className="plain press" prefetch={false} href="/?card=interests">
          <ArrowLeft size={15} aria-hidden /> {received ? "See the cards" : "Back to card"}
        </Link>
      </header>
      <div className="flight-table">
        <div className="flight-caption">
          <h1>{received ? "A flight for you." : "Draw with the kite."}</h1>
          <p role="status">
            {notice ||
              (received
                ? "A friend drew this in the sky."
                : empty
                  ? "Drag in the sky. Send a replay to a friend."
                  : full
                    ? "Out of space. Undo a line or share."
                    : "Keep drawing, or tap to add a heart.")}
          </p>
        </div>
        <Sky
          lines={lines}
          playing={playing}
          readOnly={received || full}
          onStroke={draw}
          onEnd={endReplay}
        />
        <div ref={actions} className="flight-actions">
          {empty ? (
            <button
              className="pack-pill"
              type="button"
              onClick={() => {
                draw(heart(), true);
                requestAnimationFrame(() =>
                  actions.current
                    ?.querySelector<HTMLButtonElement>(
                      still ? "button:last-of-type" : "[data-replay]",
                    )
                    ?.focus({ preventScroll: true }),
                );
              }}
            >
              <Heart size={16} aria-hidden /> Fly a heart
            </button>
          ) : (
            <>
              {!received && (
                <button
                  type="button"
                  className="pack-pill"
                  onClick={() => {
                    if (lines.length === 1) return fresh();
                    setPlaying(false);
                    setNotice("");
                    setLines(lines.slice(0, -1));
                  }}
                >
                  <Undo2 size={16} aria-hidden /> Undo
                </button>
              )}
              {!still && (
                <button
                  type="button"
                  className="pack-pill"
                  data-replay=""
                  onClick={() => setPlaying(!playing)}
                >
                  {playing ? (
                    <SkipForward size={15} aria-hidden />
                  ) : (
                    <RotateCcw size={15} aria-hidden />
                  )}
                  {playing ? "Skip" : "Replay"}
                </button>
              )}
              {received ? (
                <button className="pack-pill" type="button" onClick={fresh}>
                  <PenLine size={15} aria-hidden />
                  Draw your own
                </button>
              ) : (
                <ShareLink
                  href={"/postcard#" + encodeFlight(lines)}
                  className="pack-pill"
                  title="A flight for you"
                  onSent={(copied) => setNotice(copied ? "Replay link copied." : "")}
                >
                  Share replay
                </ShareLink>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
