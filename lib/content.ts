/**
 * Fonte única de todo o conteúdo do site.
 * Regra de tom (spec 2026-07-15): isto não é o currículo — descreve o trabalho
 * qualitativamente, sem métricas, percentuais ou contagens.
 */

export const site = {
  name: "Pedro Ernesto",
  role: "Software engineer",
  location: "João Pessoa, Brazil",
  currently: "Maestro (mobile.dev)",
  email: "pedroernestovogado@gmail.com",
  url: "https://pedroernesto.me/",
  github: "https://github.com/pedro18x",
  githubUser: "pedro18x",
  linkedin: "https://linkedin.com/in/pedroernestovogado",
  description:
    "Full stack software engineer from João Pessoa, Brazil. I like figuring out why complex systems break, and building them so they don't.",
};

export const bio = {
  /** Frase curta que ancora o rail, sob o nome */
  thesis: "I like figuring out why complex systems break, and building them so they don't.",
  prefix: "I'm from João Pessoa, Brazil, finishing my CS degree at UNIPÊ and working at ",
  linkText: "Maestro",
  linkUrl: "https://maestro.dev",
  suffix: ".",
};

export interface TimelineEntry {
  period: string;
  title: string;
  org: string;
  orgUrl?: string;
  description?: string;
  /** Linha visível com a entrada recolhida (entradas expansíveis) */
  summary?: string;
  bullets?: string[];
  /** Products worked on in this role, linked under the entry. */
  links?: { label: string; url: string }[];
}

export const workEntries: TimelineEntry[] = [
  {
    period: "Mar 2026 – Present",
    title: "Software Engineer",
    org: "Maestro (mobile.dev)",
    orgUrl: "https://maestro.dev",
    summary: "Full stack work on UI testing tools.",
    bullets: [
      "Rebuilt the Maestro MCP server, the piece that lets AI agents write, run, and debug UI tests.",
      "Building tooling that evaluates how coding agents like Claude Code and Codex hold up against the live platform.",
      "The rest is everyday product work: Maestro Studio, the open-source CLI, Playwright test flows, Android and iOS device automation.",
    ],
    links: [
      { label: "Maestro CLI", url: "https://github.com/mobile-dev-inc/maestro" },
      { label: "Maestro MCP Server", url: "https://docs.maestro.dev/getting-started/maestro-mcp" },
      { label: "Maestro Studio", url: "https://github.com/mobile-dev-inc/maestro-studio" },
    ],
  },
  {
    period: "Aug 2025 – Mar 2026",
    title: "Software Engineer (Internship)",
    org: "ServiceNet Tecnologia",
    summary: "Full stack work on two data-heavy platforms.",
    bullets: [
      "Split my time between an ERP system and an affiliate transaction platform.",
      "Worked on the Vue.js frontends and built the TypeScript and Node.js modules for transaction and commission processing.",
      "Spent a lot of that time on PostgreSQL performance and keeping data intact, with S3 for storage and everything running in Docker.",
    ],
  },
  {
    period: "Feb – Jun 2023",
    title: "Software Engineer",
    org: "Software Factory (UBTech Office, UNIPÊ)",
    description: "First team experience: building apps and REST APIs with Django REST Framework.",
  },
];

export const educationEntries: TimelineEntry[] = [
  {
    period: "2023 – 2026",
    title: "B.S. Computer Science",
    org: "UNIPÊ",
    description: "Final year; I graduate in December 2026.",
  },
];

export const volunteerEntries: TimelineEntry[] = [
  {
    period: "Aug – Dec 2023",
    title: "Computing Tutor",
    org: "Solidarity Computing School",
    description:
      "Taught intro computing to kids: lesson plans, hands-on activities, and keeping track of how everyone was doing.",
  },
];

export interface ProjectItem {
  name: string;
  url: string;
  description: string;
  /** Prévia exibida no hover-card (quick look); nada a lê hoje. */
  image?: string;
  tags: string[];
}

export const projects: ProjectItem[] = [
  {
    name: "earthToPixels",
    url: "https://earthtopixels.com",
    description:
      "Aerial map tiles turned into isometric, SimCity-style pixel art, one city at a time. A side project with friends; João Pessoa is the first city.",
    tags: ["Side project", "Pixel art"],
  },
  {
    name: "pedroernesto.me",
    url: "https://github.com/pedro18x/Portfolio-PedroDev",
    description:
      "This site: a pack of five cards in a 3D scene, built with Next.js, React Three Fiber, and GSAP. The source is on GitHub.",
    tags: ["Next.js", "Three.js", "GSAP"],
  },
];
