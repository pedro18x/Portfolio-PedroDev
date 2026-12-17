# Five cards, one coast

**Portfolio study · 17 December 2026 · Local production build**

Pull the seal to the far edge and hold it there. There’s a lighthouse to the left of the yellow hoodie and a lit window to the right. Move across the picture. The kite turns first, then the tail catches up. Release to turn the five sections of coastline into the five cards.

![The printed cover, the opening folds, the turn and the final fan](evidence/coast-deal.webp)

## The decision

The original [study](../../BREAKTHROUGH.md) identified a double image during the deal. We spent too long drawing a hand around the problem. The important part of B was that the thing on the cover could come away in your fingers. The new cover is the middle fifth of a print. The other four parts fold out from behind it. That makes it possible to follow a single sunset through the opening.

I tried keeping the fan throughout and letting the horizon bend with it. That read as five related pictures. A straight line of water across four cuts makes the instant of recognition much stronger. The fan now arrives a beat later, after the turn. The open sky above the cards gives the kite somewhere to go.

On narrow screens the middle panel keeps the same visual weight as a single playing card. A hold lets you travel from the palms to the studio. A tap carries on automatically. You can also open with Enter, hold Space during the reveal and steer with the arrow keys. Release, cancel or leave the window to continue. Reduced motion goes straight to the cards. The list, direct links and fallback stay available.

## What carries through

- **05, Work.** Look at a card, then visit the monitor on the back of Work. Its miniature remembers the previous choice. Open Work through the screen. The light at the end of the page leads to the moon in Contact.
- **03, Interests.** Follow the kite past the edge and choose “Send the other half”. The sender and recipient get opposite ends of one string. They can also open both halves on one screen. A small burgundy bow stays with the pack on the return. Cancelling a share leaves the clipboard alone.
- **Voice and type.** The opening uses the original invitation and adds no instructions to the page. The new artwork uses the portfolio’s own figure and printing routines. Both Geist faces retain the site’s weights and glyph metrics. Trimming the unused light end removed 19,496 bytes from the two font files.

## Design and motion

The [Window](https://app.paper.design/file/01MA0QRATQDXX02AGVW5XEF7M7/Pa3) and [Kite](https://app.paper.design/file/01MA0QRATQDXX02AGVW5XEF7M7/Pa2) studies are in Paper. Paper refused creation of a new file because the weekly MCP allowance was exhausted. No existing file was edited. The new [Paper component](https://paper.design/docs/components) source and its eight flex layout studies are in the local review. Both arrangements were rendered from JSX in Chrome. They still need an in-app import to establish Paper compatibility.

I used [Origami Simulator](https://origamisimulator.org/) as a reference for alternating folds. The site computes the hinge positions from one progress value, so putting the cards away can follow the same path backwards. The release uses the existing [GSAP](https://gsap.com/docs/v3/Eases/) timeline. Normal playback gives the expanded view about a third of a second of extra time. A held pull pauses that timeline while the kite continues to move.

[Cinetic](https://github.com/Leonxlnx/cinetic) supplied the motion review method and the frame-strip tool. Scrubbing the original and new recordings with the sound off made it easy to follow the yellow figure through the cut. [Spector.js](https://spector.babylonjs.com/) recorded 26 draw calls on the open coast and 24 in the fan. Both samples reported 57 textures and 40 programs. Those samples show the cost of individual frames. They cannot predict a phone’s frame rate. The five panels share a 144,980-byte image. If the image is late or missing at opening time, the original deal is available.

I also checked [Paper shaders](https://shaders.paper.design/) and [DialKit](https://www.dialkit.dev/). The existing print and scene already supplied the grain and motion controls. Adding a second renderer or shipping a tuning panel would have increased the cost of this opening. No runtime dependency was added. I searched X for tools and could not verify the contents of the linked post, so no claim here relies on it.

## Verification

The review includes the original recordings, a short pull and return, five full browsing recordings and the two-sided share flow. Screens cover 375, 768, 1280 and 1920 px, including both sides of all five cards, Work, Contact, Kite, the custom 404, the list, reduced motion and the non-WebGL fallback. Mobile and tablet used touch emulation. The phone videos are 374 px wide for encoding. The screenshots retain all 375 px.

The outer edges of the printed area in the held reveal were within one CSS pixel of the local horizon study at every width. That measurement covers the sheet bounds. The lighting, kite, letterforms and other scenes were checked visually. The Work and Kite comparison sheets retain the live content and focus controls even where the earlier studies simplified them.

### Performance

Lighthouse 13.1.0 on the local production build. Each score pair is mobile / desktop. Home used three cold runs per profile. Work and Contact used three mobile runs and one desktop run in the new build. The original Work and Contact checks, and both new Kite checks, used one run per profile. Values for repeated runs are per-metric medians. All new accessibility scores were 100 and all navigation CLS measurements were zero.

| Route | Original performance | New performance | Original LCP | New LCP |
| --- | ---: | ---: | ---: | ---: |
| Pack | 75 / 97 | 77 / 98 | 7.39 s / 1.33 s | 6.26 s / 1.12 s |
| Work | 95 / 100 | 95 / 100 | 3.00 s / 0.58 s | 3.01 s / 0.63 s |
| Contact | 95 / 100 | 95 / 100 | 3.00 s / 0.63 s | 2.86 s / 0.61 s |
| Kite | New route | 92 / 100 | New route | 3.30 s / 0.66 s |

The pack’s slow mobile paint remains the largest cost. The lab clocks the invitation as the largest paint after the canvas is ready. Comparing single-run numbers to the millisecond overstates precision. The score table and full sample set are both included so the small changes on Work and Contact stay visible.

Chrome DevTools recorded three unthrottled cold visits per size, each followed by opening, picking and turning Interests. The original trace was much faster on input than either build in the later session. I rebuilt the original commit and repeated the exact same sequence in muted headless Chrome 159 on the same machine. The table shows the medians in chronological order.

| Width and build | LCP | INP | CLS |
| --- | ---: | ---: | ---: |
| 375 original study | 1,270 ms | 28 ms | 0.02 |
| 375 original, rerun | 1,438 ms | 48 ms | 0.02 |
| 375 new | 1,318 ms | 46 ms | 0 |
| 1280 original study | 1,409 ms | 30 ms | 0 |
| 1280 original, rerun | 1,325 ms | 45 ms | 0 |
| 1280 new | 1,317 ms | 47 ms | 0 |

On the phone the original bottom controls moved 89 px when one row became three. Anchoring the containing box removed that shift in all three new runs. Desktop input latency was 2 ms higher than the fresh control. The samples overlap at 45 to 48 ms for the control and 46 to 48 ms for the new build. This is too close to call a repeatable difference with three samples. The earlier, faster input numbers have not been reproduced. These measurements do not establish a universal zero-regression guarantee.

The production build, TypeScript, lint and all 66 unit tests passed. Targeted browser runs covered 28 distinct desktop or phone cases. These included the seam, replay, hover, asset failure, focus return, sharing, cancellation, list scrolling, landscape, quick access to Work and reduced motion. A further six phone checks after the layout change are included in that count. All four widths were rechecked through the held opening after the adjustment. The offline review was tested for all 220 selectable media states. Sharing was simulated locally. No live message or email was sent.

## What I would push next

Watch five people open the pack without instructions. Count how many hold the strip, how many find the second half of the sunset and how many actually send it. If people miss the hold, try letting the first fold respond a little earlier under the finger. If they see the kite and share it, leave the opening alone. The more useful experiment then is to get the invitation ready sooner on slower phones.
