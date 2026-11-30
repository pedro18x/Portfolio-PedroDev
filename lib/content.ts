/**
 * Fonte única de todo o conteúdo do site.
 * Regra de tom (spec 2026-07-15): isto não é o currículo — descreve o trabalho
 * qualitativamente, sem métricas, percentuais ou contagens.
 */

export const site = {
  name: "Pedro Ernesto",
  role: "Software engineer",
  email: "pedroernestovogado@gmail.com",
  url: "https://pedroernesto.me/",
  github: "https://github.com/pedro18x",
  githubUser: "pedro18x",
  linkedin: "https://linkedin.com/in/pedroernestovogado",
  description:
    "I'm Pedro, a software engineer from Brazil. My work, my GitHub, and how to write to me.",
};

const THESIS_URL = "https://github.com/pedro18x/contradicoes-judiciais/tree/main";

export interface TimelineEntry {
  period: string;
  title: string;
  org: string;
  orgUrl?: string;
  description?: string;
  /** Linha visível com a entrada recolhida (entradas expansíveis) */
  summary?: string;
  bullets?: string[];
  /** Words of the description that lead somewhere. */
  link?: { words: string; url: string };
}

export const workEntries: TimelineEntry[] = [
  {
    period: "Mar 2026 – Present",
    title: "Software Engineer",
    org: "Maestro (mobile.dev)",
    orgUrl: "https://maestro.dev",
    summary: "Building Maestro :) End-to-end UI testing for mobile and web.",
  },
  {
    period: "Aug 2025 – Mar 2026",
    title: "Software Engineer (Internship)",
    org: "ServiceNet Tecnologia",
    summary: "Full stack, on an ERP and an affiliate platform.",
    bullets: [
      "Vue.js on the front, TypeScript and Node.js behind it. My modules handled transactions and commissions.",
      "A lot of PostgreSQL: making queries faster and keeping the data right.",
    ],
  },
];

export const educationEntries: TimelineEntry[] = [
  {
    period: "2023 – 2026",
    title: "B.S. Computer Science",
    org: "UNIPÊ",
    description:
      "My thesis finds contradictions inside court rulings. It was approved with highest honors.",
    link: { words: "My thesis", url: THESIS_URL },
  },
];

export const collegeEntries: TimelineEntry[] = [
  {
    period: "Aug – Dec 2023",
    title: "Computing Tutor",
    org: "Solidarity Computing School",
    description: "I taught kids their first computing classes.",
  },
  {
    period: "Feb – Jun 2023",
    title: "Software Engineer",
    org: "Software Factory (UBTech Office, UNIPÊ)",
    description: "REST APIs in Django, on my first team.",
  },
];

export interface ProjectItem {
  name: string;
  url: string;
  description: string;
  tags: string[];
}

export const projects: ProjectItem[] = [
  {
    name: "earthToPixels",
    url: "https://earthtopixels.com",
    description:
      "Aerial maps turned into SimCity-style pixel art, with friends. João Pessoa is the first city.",
    tags: ["Side project", "Pixel art"],
  },
  {
    name: "Contradictions in court rulings",
    url: THESIS_URL,
    description: "My thesis, written with two classmates. The code and the results are there.",
    tags: ["Thesis", "Python", "NLP"],
  },
  {
    name: "pedroernesto.me",
    url: "https://github.com/pedro18x/Portfolio-PedroDev",
    description: "This site.",
    tags: ["Next.js", "Three.js", "GSAP"],
  },
];
