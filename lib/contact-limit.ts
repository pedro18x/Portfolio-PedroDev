/**
 * The contact route's per-IP abuse limit, in memory: 5 sends per 10 minutes.
 * Per instance (a serverless deployment may run several), but it stops the
 * trivial case of a loop hitting the route directly. Only a valid message
 * the route tries to send counts, and a send that fails on the site's side
 * (no key, Resend down) is given back: a visitor retrying through an outage
 * is never told "too many" for messages that never went. Its own module so
 * the unit tests can drive it (a route file may export only Next's names).
 */
export const LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const LIMIT_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

/** Whether this address has used its sends for the window. */
export function limited(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < LIMIT_WINDOW_MS);
  if (recent.length) hits.set(ip, recent);
  else hits.delete(ip);
  if (hits.size > 1000) {
    for (const [k, v] of hits) {
      if (!v.some((t) => now - t < LIMIT_WINDOW_MS)) hits.delete(k);
    }
  }
  return recent.length >= LIMIT_PER_WINDOW;
}

/** Counts a send the route is about to try. */
export function record(ip: string, now = Date.now()): void {
  hits.set(ip, [...(hits.get(ip) ?? []), now]);
}

/** Gives back the latest count after a send failed on the site's side. */
export function refund(ip: string): void {
  hits.get(ip)?.pop();
}
