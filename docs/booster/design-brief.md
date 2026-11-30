# Claude Design brief: Pedro Ernesto's booster-pack portfolio

Paste everything below this line into a new Claude Design session.

---

Design the visual system for my personal website, pedroernesto.me. The whole site is an interactive booster pack of trading cards about me: a small sealed foil pouch opens to reveal five cards; you pick one up, turn it over, read it, and follow at most one link. There is no header, navigation bar, footer, hero text, or page sections around the object. The interaction is the website. I need artboards I can hand to an engineer who already has the 3D scene running (Three.js), so design the printed surfaces and the compositions, not the animation.

About me, so the copy stays true: I'm Pedro Ernesto, a software engineer from João Pessoa, Brazil, finishing a Computer Science degree at UNIPÊ (graduating December 2026). I work at Maestro on developer tooling; that is one card, not the theme. Things I like: hiking, the beach, games, trading cards. My GitHub is pedro18x. Never invent facts, numbers, trails, games or achievements. Never make the site about my employer.

Art direction: light, quiet, precise, like a well-printed collectible photographed in a soft studio. Stage off-white #fafbf9, ink #272a29, muted #737773, paper #f7f8f3, pale sage/silver foil for the pouch, a single restrained champagne accent (#e9dcb4 family) only on the special card. Type: Geist Sans for reading, Geist Mono for collector metadata, uppercase tracked small labels. No gradients as decoration, no glow, no dark mode, no em dashes in copy. Motion inspiration only: PACC studio pack-opening renders; TCG proportions. Balatro is a pixel-art taste reference, not a source: no tarot, suits, jokers, scoring or its terminology.

The five cards are identical 63:88 portrait cards with thin paper stock and 3 mm corners. Rarity is a surface finish, never a measure of importance. The artwork in every art window is a looping abstract video I already have (five pixel/generative loops: "aura" soft pastel noise, "frond" sketched plant on green, "bloom" pixel mandala in red and orange, "prism" glitchy CMYK pixels, "husk" pink halftone blobs on navy). Treat the art as a colourful rectangle you place; the rest of the card must stay calm around it.

Cards, in set order, with the exact copy (overhauled 2026-09-10: the words are the live site's, pedroernesto.me; no taglines):

1. Pedro Ernesto. Subject: About me. Common. Framed art window, matte stock. Front line: "Software engineer. / João Pessoa, Brazil." Reverse heading "Software engineer." Body: "I like figuring out why complex systems break, and building them so they don't." / "I'm from João Pessoa, Brazil, finishing my CS degree at UNIPÊ. I build whatever the problem needs. Right now I'm doing that at Maestro." Meta: "João Pessoa, Brazil · Class of 2026". Action: "Get in touch" (opens the contact page: "Get in touch." / "I read everything and reply from <email>."). Art: aura.
2. Education. Subject: B.S. Computer Science. Uncommon. Framed art, restrained silver-sage metallic border. Front: "Final year at UNIPÊ. / Class of 2026." Reverse heading "Computer Science at UNIPÊ." Body: "B.S. Computer Science, 2023 to 2026. Final year; I graduate in December 2026." / "Feb to Jun 2023: Software Factory (UBTech Office, UNIPÊ), my first team experience, building apps and REST APIs with Django REST Framework." / "Aug to Dec 2023: computing tutor at the Solidarity Computing School. Taught intro computing to kids: lesson plans, hands-on activities, and keeping track of how everyone was doing." Meta: "UNIPÊ · 2023 to 2026". No action. Art: frond.
3. Interests. Subject: Outside work. Rare. Framed art with a holographic art window; text area stays calm. Front: "Hiking, the beach, / games, trading cards." Reverse heading "Outside work." Body: "Things I like: hiking, a day at the beach, games, and trading cards." / "The trading cards are where this pack's format comes from." Meta: "Likes · Hiking · Beach · Games · TCGs". No action. Art: bloom.
4. On GitHub. Subject: Activity. Ultra rare. Extended art with etched foil and a protected text panel. Front: "Contribution activity, / last 26 weeks." Reverse heading "Activity, week by week." Body: "My public contribution activity, half a year at a time. The repositories are on GitHub." Meta: "github.com/pedro18x". Action: "Open GitHub". The reverse also carries the real contribution calendar, half a year at a time. Art: prism.
5. Work. Subject: Current role. Special rare. Full-art layout, fine champagne border, restrained prismatic finish. Front: "Software engineer at Maestro. / Since March 2026." Reverse heading "Building Maestro." Body: "Software engineer at Maestro (mobile.dev) since March 2026: full stack work across the MCP server, Maestro Studio, and the open-source CLI." / "Rebuilt the Maestro MCP server, the piece that lets AI agents write, run, and debug UI tests. Building tooling that evaluates how coding agents like Claude Code and Codex hold up against the live platform." / "Before that, an internship at ServiceNet Tecnologia: full stack work on two data-heavy platforms." Meta: "Maestro (mobile.dev) · Since March 2026". Action: "Full work history" (the card grows into the full page, whose intro is one paragraph: "Software engineer at Maestro (mobile.dev) since March 2026. Before that, an internship at ServiceNet Tecnologia and a first team experience at UNIPÊ's Software Factory."). Art: husk.

Front hierarchy: title top-left, collector number "PE / 0n" top-right in mono, art, small uppercase subject label, the two-line front summary, then a rule with the rarity glyph and label bottom-left and "0n / 05" bottom-right. Reverse hierarchy: mono header "PEDRO ERNESTO" and "0n / 05" over a hairline, heading, body of two short paragraphs at 16 to 18 px equivalent, meta line in mono, and the single action above a hairline at the bottom. The reverse is quiet paper on every rarity.

The pouch prints: "PERSONAL COLLECTION / 01", "Pedro Ernesto", "SOFTWARE ENGINEER." (the live site's role line; "A LITTLE MORE HUMAN." until 2026-09-10), the same art in a window, "FIVE CARDS. ONE PERSON.", "JOÃO PESSOA, BRAZIL · FIRST EDITION". Crimped seals top and bottom, a tear strip along the top with "TEAR HERE" and arrows.

Sound (added 2026-09-10): uisfx cues, pack "zen", on state transitions only, quiet, on by default with a "Sound on / Sound off" text action in the status line. Nothing before the first gesture, nothing on hover, focus or the calendar.

Please produce these artboards, each at 1440×900 desktop and 390×844 mobile unless noted:

1. The five card fronts at print scale (63×88 mm at 8 px/mm), one per rarity, showing how the finish changes the border, window and text panel while the layout stays consistent.
2. The five card reverses at the same scale.
3. The pouch front and back, flat, at print scale.
4. Arrival: the sealed pouch alone on the stage with the quiet instruction line and two text actions ("Open the pack", "View collection").
5. The hand: five cards fanned on desktop; on mobile one centred card with neighbours peeking and arrow controls.
6. Inspecting: one card lifted large, others receded below, with the contextual controls "←", "Turn card", "Put back", "→" outside the card.
7. Reading: the reverse settled flat, sharp text, the action link.
8. Unfolded page: what the Selected work card becomes when it grows into a full page: single column, the card's header and heading kept, then experience, education and projects lists, and a "Return to the collection" link. Same for a Contact page with a name/email/message form.
9. Text-first fallback: the five cards as a plain readable list for no-WebGL visitors.

Constraints for the deliverable: keep colour inside the art windows and the special card's border; everything else near-grayscale. Show real text, not lorem ipsum. Keep controls at least 44 px tall. Mark any place where you had to guess, so I can correct it rather than ship it.
