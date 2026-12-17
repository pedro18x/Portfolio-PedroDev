# Five cards, one coast

## Timing

**Local motion study · 17 December 2026 · f8f9175 to e1ff7a2**

I compared the original opening, a faster cut and a continuous deal in Cinetic. The faster cut still squeezed the coast into a tiny stack and then expanded it again. In the continuous deal, the outside cards turn as they travel. Follow the figure in the yellow jacket from the wrapper to the centre card.

| Action | Timing at normal speed |
| --- | --- |
| Tap to tear | The seal takes up tension over a 310 ms pull. A drag carries its own speed. |
| See the coast | From the first lift, 800 ms to unfold, 460 ms aligned with the kite drifting, 800 ms to deal. |
| Handle a card | 285 ms to step, 370 ms to lift, 405 ms to turn, 425 ms to return. Keyboard moves cap at 220 ms. |
| Put the pack away | The cards gather face up. The wrapper catches the stack at 820 ms and the seam closes behind it. |
| Replay a drawing | The kite arcs between strokes. Small marks get at least 155 ms before the replay scales to fit the 4.3 s limit. |

The [opening clock](../../lib/pack/opening.ts) blends the speeds into and out of the landscape. The [motion tests](../../tests/unit/motion.spec.ts) check the release point, the coast at 30, 60 and 120 frames per second, and the stacking order as the pack closes.

I checked the Cinetic strips against Chrome's frame trace. During the panorama, the clock advanced on every refresh but the canvas often drew on alternate refreshes. The [choreographer](../../components/pack/choreographer.tsx) now requests the next draw from within the current one while the timeline is playing. The paused hand and the covered scene each recorded zero draws over 800 ms on both layouts.

| Viewport | Opening to interactive hand | 95th percentile interval between draws |
| --- | --- | --- |
| 375 × 812 | 2602 to 2433 ms | 33.6 to 16.9 ms |
| 768 × 1024 | 2602 to 2436 ms | Not traced |
| 1280 × 800 | 2586 to 2419 ms | 33.9 to 17.2 ms |
| 1920 × 1080 | 2592 to 2432 ms | Not traced |

These are local Chrome samples at 60 Hz. I measured unheld phase changes at all four sizes on e666662 and repeated the two draw traces on e1ff7a2. The opening produced zero layout shift at every size. One cold Lighthouse run per profile on each version gave the same performance scores, 94 mobile and 100 desktop, with accessibility at 100 on both. Interaction latency varied across the traces. The final phone sample measured 71 ms against 67 ms originally, and desktop measured 36 ms against 48 ms.

For the final hold check, I withheld animation callbacks for about 433 ms across the coast. Previously a held finger or Space could miss it. Both now keep the coast visible and finish the deal on release. The [browser test](../../tests/e2e/opening.spec.ts) also checks how often a frame reaches WebGL.

Cinetic flagged the still postcard while the test waited for input. I kept the paper still so the visitor can start drawing anywhere. Reduced motion goes straight to the finished print.

The production build, types, lint, 91 unit tests and 106 browser tests passed. The browser suite skipped 44 cases scoped to the other layout. Five independent reviews passed. Phone checks used Chrome touch emulation and Playwright WebKit. A physical iPhone remains untested.

## Draw with the kite

![The Interests card before, during and after drawing](evidence/draw-with-the-kite.webp)

Choose “Draw with the kite” on the back of Interests. The view pulls back to the lighthouse, leaving the sky on the card free to draw in. Drag to draw or tap to dot the paper. Return to the card and the drawing stays with it for this visit. With the keyboard, move with the arrows and press Space to start or finish a stroke. “Share replay” appears after the first mark. Reduced motion shows the finished drawing immediately.

A shared link opens a standalone replay. The drawing lives in the link after `/postcard#`. Anyone with that link can view it. The print holds up to 32 strokes and 480 points. Undo works from the original pen samples. Existing `/kite` links still open the two printed halves.

## Taking a card out of the pack

**Local release check · 17 December 2026 · 5750bb4**

A card keeps its width as you turn it. The phone leaves about 26 px on each side of the front at 375 px. On the reverse of Interests the paper shifts a little to the left so the kite can fly outside it. Neighbouring cards slide out to the sides. On desktop their corners remain within reach at the bottom of the screen.

![The phone hand, the lifted Interests card and its reverse with the kite](evidence/phone-turn.webp)

The phone used to ask a hidden video element to play the card. A browser could take over the screen. On touch devices the site now decodes frames from the six local silent clips directly into WebGL. The five cards in the hand share one loop. Picking a card switches to its illustration. A browser without a compatible decoder gets a sharp still. The desktop keeps its muted inline texture.

The two controls beside the signature do different jobs. Pause artwork stops the moving print and the kite without closing the card. Sound keeps its own setting. Reduced motion, data saving, reading the list and moving the tab into the background suspend playback.

### What changed in the first second

The pack starts in colour. The lens pulls into focus over 320 ms. Each opening image comes from the original camera render, with the empty area around the foil trimmed. The phone image dropped from 106,364 to 88,364 bytes. Starting the renderer after the first paint keeps the full-size wrapper prints out of the first frame’s way. Direct links to a card still start immediately.

The print on the back of the deck now loads independently of the five faces. A tap during the invitation gets the complete landscape even while the card faces are being drawn. The Work and Contact introductions have separate columns for copy and artwork above 599 px.

### Measurements

The baseline is the previous coast build at 60c2fef. The earlier opening study below also reports measurements for the original portfolio. Each entry here uses three cold runs of the local production build, Chrome 159 and Lighthouse 13.1.0. Times and scores are per-metric medians.

| Profile | Performance | Accessibility | Largest contentful paint | Total blocking time |
| --- | ---: | ---: | ---: | ---: |
| Mobile | 78 to 94 | 100 to 100 | 6.29 s to 3.00 s | 64 ms to 63 ms |
| Desktop | 98 to 100 | 100 to 100 | 1.12 s to 0.57 s | 0 ms to 0 ms |

Chrome originally counted the invitation as the largest paint. It now counts the pack itself. The difference includes that change in what Chrome measured. It does not mean the whole interaction is twice as fast. The first mobile navigation also transferred about 1.35 MB, down from 2.17 MB. In particular, the hand’s loop stays idle while the pack is sealed.

Three unthrottled Chrome DevTools traces per width covered the reload, opening, pickup and turn. Median interaction to next paint at 375 px was 45 ms, previously 47 ms. At 1280 px it was 47 ms, previously 48 ms. Layout shift was zero in both sets. The small input differences are within run-to-run variation.

I also timed the invitation itself. A cold local visit to the final version produced it in 975 ms on the phone and 981 ms on desktop, medians of three. In a single phone run limited to 1.6 Mbps with 120 ms latency and no CPU throttling, the picture appeared in 1.91 s and the invitation took 6.14 s. That delay on a weak connection is the next thing I would work on.

### Testing the turn

Chrome and WebKit each uploaded 292 distinct frames of Interests on a 375 px touch viewport, crossing the eight-second loop in presentation order. They averaged 29.90 and 29.98 frames per second. Neither started a video element or reported a fullscreen event. Both stopped decoding when paused. These are desktop engines with phone emulation. Physical iOS Safari remains unverified.

The production build, type check, lint and 82 unit tests passed. The browser suite passed all 96 applicable checks. The other 44 cases were scoped to a different platform. Six checks repeated three times on both layouts gave 36 more passes, including the first tap, focus handoff, artwork controls and the space beside the page illustrations. Opening with Enter and holding Space gave focus back to Interests at 375, 768, 1280 and 1920 px. The narrow layout intentionally clears the header while the coast fills the stage.

The first release review passed two of five votes. The reviewers caught the clipped Work introduction, missing pause action, change of card size and a blur behind the controls. Four passed on the second review. The remaining reviewer asked for a fresh run after the new control and a focus assertion on the phone. The new test follows focus to the active card in the keyboard list even when the extra Pick up button is visible.

All five reviewers passed the final build. The phone reverse stays slightly left of centre to make room for the kite. The wide layout keeps the other cards just within reach at the bottom. Both are intentional. Reviewers also noted that the 768 px hand has small type before pickup.

### Comparing the frames

The local review includes the Paper component and its four flex studies. For the release captures, I compared the print boundaries in those studies with the held coast and checked horizon, string and foil alignment visually. The largest single-edge differences were 2 px at 375, 3 px at 768, 3 px at 1280 and 4 px at 1920. The live tableau is still easing while held. The comparison films show the original version at 6fbaeaf on the left and the revised opening on the right. The earlier recording holds its last frame when it ends.

Paper’s weekly MCP limit prevented creating another file. The new component was checked locally against the existing studies. Import into Paper remains unverified. No existing Paper file was edited.

---

## Earlier opening study

**Opening study · 17 December 2026 · Local production build · b50e233**

Tap the pack once. The strip curls, the stack rises through the torn edge and the sleeve drops. Follow the string from the yellow sleeve into the next card. For a moment all five cards belong to one picture.

![The sealed pack, the lifted stack, the falling wrapper, the portrait coast and the hand](evidence/coast-deal.webp)

## A different cut for a tall screen

In the [first study](../../BREAKTHROUGH.md), the most promising moment was lifting the picture from the wrapper. The first version of the coast gave that moment to anyone with a wide screen. A phone could see about three cards. The other two, including the window at the edge of the studio, required a hold and a pan.

Fitting five cards side by side at 375 px would have left each one about 70 px wide. Panning automatically would have forced a reader to remember the first end of the picture while looking at the second. Instead the lighthouse, grass, sailboat and studio take the four corners. The fifth card floats a little closer. The string leaves that card and finds the kite above the boat. You can see both ends on the first tap.

The choice follows the shape of the stage. A portrait tablet gets the tall print. Wide screens get a long, level horizon. Rotate the screen and the other sheet loads. The five cards share one image at a time. The tall sheet is 144,000 bytes and the wide one is 142,742 bytes. The previous single sheet was 144,980 bytes. The artwork uses the same ink and grain routines as Interests.

## What the hand feels

The opening invitation sits nearer the pack on a phone. The stack follows the tilt of the pouch until the bottom edge clears the mouth. The four outside cards move behind the centre as they turn, so the figure stays visible through the change of scale. The cards land directly in the swipeable hand. Putting the pack away reverses the path.

Hold during the opening to keep the sky open. Drag from wherever you started to steer the kite. With the opening button focused, press Enter, then hold Space and use the arrow keys. Releasing Space returns focus to Interests. Escape or a cancelled touch lets the deal finish. Reduced motion takes the short route to the hand. Direct links, the list and the fallback remain available.

## What carries through

- **05, Work.** Look at a card, then visit the monitor on the back of Work. Its miniature remembers the previous choice. Open Work through the screen. The light at the end of the page leads to the moon in Contact.
- **03, Interests.** The two illustrations meet in the postcard. The kite follows the pen, then settles in open sky.
- **Voice and type.** The opening uses the original invitation and adds no instructions to the page. The new artwork uses the portfolio’s own figure and printing routines. Both Geist faces retain the site’s weights and glyph metrics. Trimming the unused light end removed 19,496 bytes from the two font files.

## Three rounds of review

Each round had five independent model reviews covering composition, touch discovery, illustration, physical motion and rendering. The reviewers judged captured frames and, in some cases, the implementation. The votes describe those reviews. No person tested a physical phone in this pass.

| Round | Passes | What the reviewers saw |
| --- | ---: | --- |
| 1 | 0 of 5 | The phone cropped the view. The cards spread through the wrapper and the empty sleeve turned into a dark blur. |
| 2 | 4 of 5 | The deck cleared the foil and the portrait scene fit. On desktop the kite still jumped across the top edge on its way back. |
| 3 | 5 of 5 | The kite crosses the seam within the printed sky. The coast holds long enough to read and gathers into the hand. |

Two details worth watching in the recordings are a brief edge of stock to the left during the desktop turn and the scale of the resting fan on a portrait tablet. Neither blocked the last round.

## Design and motion review

The [Window](https://app.paper.design/file/01MA0QRATQDXX02AGVW5XEF7M7/Pa3) and [Kite](https://app.paper.design/file/01MA0QRATQDXX02AGVW5XEF7M7/Pa2) studies are in Paper. Paper reported that its weekly MCP allowance was exhausted when asked to create a new file. No existing file was changed. The local review includes an editable [Paper component](https://paper.design/docs/components) and four flex layouts rendered in Chrome. Import into Paper remains unverified.

[Cinetic](https://github.com/Leonxlnx/cinetic) frame strips made the extraction and the turn easy to compare without sound. The Chrome DevTools recordings compare 6fbaeaf with the revised opening at 375 and 1280 px. The phone film is encoded at 374 px. Screenshots keep the full 375. Both recordings show normal playback. The final input change only affects fast keyboard holds.

The local study freezes the composition. The build continues to ease into the hold and the kite responds to steering. Comparing the outer printed bounds of the study and held screenshots gave these maximum differences on a single edge. This measures placement only. I checked the seam, thread and shadows visually.

| Viewport | Layout | Largest edge difference |
| --- | --- | ---: |
| 375 × 812 | Four corners with raised centre | 1 px |
| 768 × 1024 | Four corners with raised centre | 2 px |
| 1280 × 800 | Horizontal | 2 px |
| 1920 × 1080 | Horizontal | 6 px |

## Production checks

The production build, TypeScript, lint and 74 unit tests passed. Seven phone and 19 desktop browser cases covered opening, cancellation, browsing, hover, replay, sound, reduced motion and fallback. A fast Enter followed by Space exposed a focus handoff while the prompt faded. The stricter keyboard test passed three consecutive times after the change. Chrome used emulated touch for phone and tablet. No runtime dependency was added.

Chrome 159 and Lighthouse 13.1.0 ran on the local production build. Each value below is the median of three cold runs. LCP is the largest contentful paint. TBT is total blocking time. The earlier opening is the immediate baseline, 6fbaeaf.

| Profile | Performance | Accessibility | LCP | TBT | Layout shift |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mobile, earlier | 77 | 100 | 6.26 s | 75 ms | 0 |
| Mobile, revised | 78 | 100 | 6.29 s | 64 ms | 0 |
| Desktop, earlier | 98 | 100 | 1.12 s | 0 ms | 0 |
| Desktop, revised | 98 | 100 | 1.12 s | 0 ms | 0 |

Separate unthrottled Chrome DevTools traces covered a cold reload, opening the pack, picking up Interests and turning it over. Each cell is the median of three traces. INP is interaction to next paint.

| Viewport | LCP, earlier → revised | INP, earlier → revised | Layout shift, earlier → revised |
| --- | ---: | ---: | ---: |
| 375 × 812 | 1,318 → 1,314 ms | 46 → 47 ms | 0 → 0 |
| 1280 × 800 | 1,317 → 1,312 ms | 47 → 48 ms | 0 → 0 |

The 1 ms input changes fall within the variation of the samples. The slow mobile paint is still the largest cost. These tests cannot establish performance on every device. The review includes the sample values and trace summaries.

## What I would push next

Watch someone draw on a phone without prompting. See whether they send a replay and whether the recipient draws one back.

## Archive of the first coast study

The following observations and route measurements concern the earlier build and its separate review bundle. The card faces, Work, Contact, and the Kite route were unchanged in this pass.

The first study drew on [Origami Simulator](https://origamisimulator.org/) for alternating folds and used the existing [GSAP](https://gsap.com/docs/v3/Eases/) timeline. [Spector.js](https://spector.babylonjs.com/) captured 26 draw calls on the earlier open coast and 24 in the fan. Both samples reported 57 textures and 40 programs. These counts belong to the earlier scene. They do not predict a phone’s frame rate.

I also checked [Paper shaders](https://shaders.paper.design/) and [DialKit](https://www.dialkit.dev/). The existing print and scene already supplied the grain and motion controls. I searched X for tools and could not verify the contents of the linked post, so no claim here relies on it.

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
