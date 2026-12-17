import { expect, test } from "@playwright/test";
import {
  addStroke,
  decodeFlight,
  encodeFlight,
  heart,
  MAX_STROKES,
  type Flight,
} from "../../lib/pack/flight";

test("the print and its replay have identical curves, including separate strokes", () => {
  const flight = addStroke(addStroke([], heart()), [
    { x: 0, y: 0 },
    { x: 1008, y: 1100 },
  ]);
  expect(decodeFlight(encodeFlight(flight))).toEqual(flight);
  expect(flight[1]).toEqual([
    { x: 0, y: 0 },
    { x: 1008, y: 1100 },
  ]);
});

test("even a full postcard fits in a link and preserves each stroke's two ends", () => {
  let flight: Flight = [];
  const line = Array.from({ length: 1000 }, (_, i) => ({
    x: i,
    y: Math.round(550 + 450 * Math.sin(0.47 * i)),
  }));
  for (let i = 0; i < MAX_STROKES; i++) flight = addStroke(flight, line);
  const code = encodeFlight(flight);
  expect(code.length).toBeLessThan(1500);
  expect(decodeFlight(code)).toEqual(flight);
  expect(flight.length).toBe(MAX_STROKES);
  for (const stroke of flight) {
    expect(stroke[0].x).toBe(0);
    expect(Math.abs(stroke[stroke.length - 1].x - 999)).toBeLessThanOrEqual(1);
  }
});

test("partial, oversized and unrecognised marks are rejected", () => {
  for (const code of [
    "",
    "...",
    "AA",
    "ABC",
    "AAAAAAA",
    "A".repeat(1443),
    "ABCDEF.",
    ".ABCDEF",
    "<path>",
    "ABC%20",
    "ABCDEF\n",
    Array(33).fill("ABCDEF").join("."),
  ]) {
    expect(decodeFlight(code)).toBeNull();
  }
});
