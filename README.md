# Pedro Ernesto, Portfolio

> [pedroernesto.me](https://pedroernesto.me/)

The website is a booster pack. A sealed foil pouch opens into five trading cards about me: who I am, what I'm studying, what I like, what I build on GitHub, and what I do at work. You tear the pack (or spin it around first), pick a card, turn it over by dragging, read it, and two of the cards unfold into full pages. No header, no nav, no footer: the interaction is the site.

## Tech

- **Next.js 14** (App Router) with **TypeScript**, **Tailwind CSS 4**, Geist Sans and Geist Mono via `next/font`
- **Three.js** through **React Three Fiber** for the pack and the cards (real geometry, physical materials, video art), rendered on demand so the scene sleeps at rest
- **GSAP** for the opening choreography, pickup, flip and return
- The card reverse is printed on the card itself (a canvas texture drawn with the site's fonts) and stays a card while you read: it tilts, turns and follows the pointer; the printed action is a real link. The same five cards exist as plain HTML ("View as a list", and the no-WebGL fallback), and the unfolded pages are ordinary pages
- **Resend** for the contact form; the GitHub card reads the public contribution calendar server-side (or GraphQL with a token), regenerated hourly

## Structure

```
app/                page (the pack), work, contact, api/contact
components/pack/    experience (state + HTML layer), scene, pouch, cards, choreographer, unfolded page, PE mark
lib/cards.ts        the five cards: copy, rarity, art, actions
lib/pack/           reducer, layout math, textures, studio environment, geometry, gestures, tunables
public/art/         the five looping art videos (webm + mp4 + poster)
docs/booster/       spec, progress notes, evidence, design brief
```

## Running locally

```bash
npm ci
cp .env.example .env.local   # both keys optional to build and run
npm run dev
```

`RESEND_API_KEY` is needed to send, not to build: without it the contact route answers 503 and the form says sending is off. `GITHUB_TOKEN` gives the GitHub card exact daily counts; without it the card reads the public profile.

## Accessibility and fallbacks

Everything works with a keyboard (arrows, Space turns the card, Enter, Escape), announces state changes and reads the card text aloud, respects reduced motion (the opening collapses to one short transition), and renders the five cards as a plain readable list when WebGL is unavailable or on request. Card links are shareable: `/?card=github` opens that card directly.

## Checks

```bash
npm run typecheck        # tsc
npm run lint             # next lint (app, components, lib, emails, tests)
npm run format:check     # prettier
npm run test:unit        # seconds, no browser: the reducer, the GitHub data path, the contact route, geometry
npm run test:e2e         # Playwright, against a running server (BASE_URL, default http://127.0.0.1:3457)
```

Every push runs the first four and a production build in CI (`.github/workflows/ci.yml`); the browser suite is heavy and runs by hand.

The end-to-end suite drives real pointer, touch and keyboard input (tear, cancel, flick, replay, grab, reading, history, the calendar) in headless Chrome. Point `BASE_URL` at a production build; it never builds or starts anything itself.
