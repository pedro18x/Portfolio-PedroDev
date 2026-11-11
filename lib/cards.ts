/**
 * The five cards. Single source of truth for everything printed on a card
 * (canvas textures) and everything read on a card (the HTML reading surface).
 * Copy rules: the words are the live site's (lib/content.ts, pedroernesto.me),
 * plain and factual: no taglines, no invented hobbies, no metrics, no em
 * dashes. Rarity is a finish, never a measure of importance.
 */
import { bio, site } from "./content";

export type Rarity = "common" | "uncommon" | "rare" | "ultra" | "special";

export type CardId = "pedro" | "learning" | "interests" | "github" | "work";

/** Where a primary action leads. `unfold` grows the card into a page. */
export type PrimaryAction =
  | { kind: "unfold"; label: string; route: "/work" | "/contact" }
  | { kind: "external"; label: string; href: string };

export interface Card {
  id: CardId;
  /** Printed title on the front head and used as the accessible name. */
  title: string;
  /** Small uppercase descriptor above the front one-liner. */
  subject: string;
  rarity: Rarity;
  /** 1-based position in the set; printed as "0n / 05". */
  collectorNumber: number;
  /** One or two short lines on the front. Line breaks are literal. */
  frontSummary: string;
  reverseHeading: string;
  /** Up to about eleven printed lines in total, one paragraph per entry. */
  reverseBody: string[];
  /** What the unfolded page says under its heading; the reverse body when absent. */
  pageIntro?: string[];
  /** Mono metadata line at the foot of the reverse. */
  metadata: string;
  primaryAction?: PrimaryAction;
  /** Looping video in /public/art (id.mp4 + id.jpg poster). */
  artAsset: ArtId;
  /** Which finish masks the material pass should apply. */
  finishMask: "none" | "border" | "art-window" | "extended" | "full-art";
  /** Route rendered when this card is unfolded, if any. */
  detailRoute?: "/work" | "/contact";
}

export type ArtId =
  | "aura"
  | "frond"
  | "bloom"
  | "prism"
  | "husk"
  | "desk"
  | "lecture"
  | "trail"
  | "greenhouse"
  | "stack";

export const artSrc = (id: ArtId) => ({
  /** The loop at 30 fps, 800 × 1000 (the print's own size). */
  webm: `/art/${id}.webm`,
  /** The same loop at 60 fps, for screens of 100 Hz and up. */
  webmFast: `/art/${id}-60.webm`,
  /** A 30 fps fallback for browsers without VP9. */
  mp4: `/art/${id}.mp4`,
  poster: `/art/${id}.jpg`,
  /**
   * The poster at the size the fan on the pack's cover needs (420 × 525),
   * so the sealed pack waits on less (riso arts only; see build-light.mjs).
   */
  cover: `/art/${id}-cover.webp`,
});

export const rarityLabel: Record<Rarity, string> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  ultra: "Ultra rare",
  special: "Special rare",
};

/** Small glyph printed next to the rarity label. */
export const rarityMark: Record<Rarity, string> = {
  common: "●",
  uncommon: "◆",
  rare: "★",
  ultra: "✦",
  special: "❖",
};

/** The finish, as printed on the card foot and the reverse's spec table. */
export const finishLabel: Record<Rarity, string> = {
  common: "Matte",
  uncommon: "Silver-sage foil",
  rare: "Holographic",
  ultra: "Etched foil",
  special: "Prismatic",
};

/** How each art loop is named on the reverse. */
export const artLabel: Record<ArtId, string> = {
  aura: "Aura · soft pastel noise",
  frond: "Frond · sketched plant on green",
  bloom: "Bloom · pixel mandala",
  prism: "Prism · glitchy CMYK pixels",
  husk: "Husk · pink halftone on navy",
  desk: "Desk · risograph, four inks",
  lecture: "Lecture · risograph, four inks",
  trail: "Trail · risograph, four inks",
  greenhouse: "Greenhouse · risograph, four inks",
  stack: "Stack · risograph, four inks",
};

export const SET_SIZE = 5;

/** What is printed on the pack itself. */
export const pack = {
  collection: "Personal collection / 01",
  name: site.name,
  /** Printed under the name on the pouch, in the live site's words. */
  tagline: "Software engineer.",
  count: "Five cards. One person.",
  edition: `${site.location} · First edition`,
  /** Edition row on every reverse. */
  editionLine: "First · João Pessoa, BR · 2026",
  domain: "pedroernesto.me",
  /** Short prefix for collector numbers: "PE / 01". */
  prefix: "PE",
};

export const cards: Card[] = [
  {
    id: "pedro",
    title: "Pedro Ernesto",
    subject: "About me",
    rarity: "common",
    collectorNumber: 1,
    frontSummary: "Software engineer.\nJoão Pessoa, Brazil.",
    reverseHeading: "Software engineer.",
    reverseBody: [bio.thesis, `${bio.prefix}${bio.linkText}${bio.suffix}`],
    metadata: "João Pessoa, Brazil · Class of 2026",
    primaryAction: { kind: "unfold", label: "Write to me", route: "/contact" },
    artAsset: "desk",
    finishMask: "none",
    detailRoute: "/contact",
  },
  {
    id: "learning",
    title: "Education",
    subject: "B.S. Computer Science",
    rarity: "uncommon",
    collectorNumber: 2,
    frontSummary: "Final year at UNIPÊ.\nClass of 2026.",
    reverseHeading: "Computer Science at UNIPÊ.",
    reverseBody: [
      "I started in 2023 and graduate in December 2026.",
      "Feb to Jun 2023: Software Factory (UBTech Office, UNIPÊ), my first team experience.",
      "Aug to Dec 2023: computing tutor at the Solidarity Computing School. Taught intro computing to kids: lesson plans, hands-on activities, and keeping track of how everyone was doing.",
    ],
    metadata: "UNIPÊ · 2023 to 2026",
    artAsset: "lecture",
    finishMask: "border",
  },
  {
    id: "interests",
    title: "Interests",
    subject: "Outside work",
    rarity: "rare",
    collectorNumber: 3,
    frontSummary: "Hiking, the beach,\ngames, trading cards.",
    reverseHeading: "Outside work.",
    reverseBody: [
      "I like hiking, a day at the beach, games, and trading cards.",
      "The trading cards are where this pack's format comes from.",
    ],
    metadata: "Likes · Hiking · Beach · Games · TCGs",
    artAsset: "trail",
    finishMask: "art-window",
  },
  {
    id: "github",
    title: "On GitHub",
    subject: "Activity",
    rarity: "ultra",
    collectorNumber: 4,
    frontSummary: "Contribution activity,\nlast 26 weeks.",
    reverseHeading: "Activity, week by week.",
    // No-break spaces keep "This site's source" on one line, so the second
    // sentence never splits the possessive from its noun.
    reverseBody: [
      "My GitHub contributions, half a year at a time. This\u00A0site's\u00A0source is there too.",
    ],
    metadata: `github.com/${site.githubUser}`,
    primaryAction: { kind: "external", label: "Open GitHub", href: site.github },
    artAsset: "greenhouse",
    finishMask: "extended",
  },
  {
    id: "work",
    title: "Work",
    subject: "Career",
    rarity: "special",
    collectorNumber: 5,
    frontSummary: "Full stack engineering.\nWeb apps and developer tools.",
    reverseHeading: "My career so far.",
    reverseBody: [
      "I started at UNIPÊ's Software Factory in 2023, building apps and REST APIs with Django REST Framework.",
      "At ServiceNet, I worked on an ERP and an affiliate transaction platform.",
      "At Maestro, I rebuilt the MCP server that lets AI agents write, run, and debug UI tests. I'm building tooling to evaluate coding agents like Claude Code and Codex against the live platform, alongside work on Studio and the open-source CLI.",
    ],
    pageIntro: [
      "I started at UNIPÊ's Software Factory, interned at ServiceNet, and now work at Maestro. On the side, I build earthToPixels with friends: pixel-art maps of real cities.",
    ],
    metadata: "Software Factory · ServiceNet · Maestro",
    primaryAction: { kind: "unfold", label: "Full work history", route: "/work" },
    artAsset: "stack",
    finishMask: "full-art",
    detailRoute: "/work",
  },
];

export const cardById = (id: string): Card | undefined => cards.find((c) => c.id === id);

/** "01 / 05" */
export const collectorString = (card: Card): string =>
  `${String(card.collectorNumber).padStart(2, "0")} / ${String(SET_SIZE).padStart(2, "0")}`;

/** "PE / 01" */
export const collectorShort = (card: Card): string =>
  `${pack.prefix} / ${String(card.collectorNumber).padStart(2, "0")}`;
