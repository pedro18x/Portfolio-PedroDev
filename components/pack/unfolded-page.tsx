"use client";

import { useEffect, useRef } from "react";
import { pack, type Card } from "@/lib/cards";
import {
  educationEntries,
  projects,
  site,
  volunteerEntries,
  workEntries,
  type TimelineEntry,
} from "@/lib/content";
import { ContactForm } from "@/components/contact-form";
import type { DetailRoute } from "@/lib/pack/routes";
import { PEMark } from "./pe-mark";

interface UnfoldedPageProps {
  card: Card;
  route: DetailRoute;
  /** "entering" fades in after the card has filled the viewport; "leaving" fades out. */
  presence: "entering" | "present" | "leaving";
  onReturn: () => void;
}

const MONO_LABEL = "font-mono text-[11px] uppercase tracking-[0.14em] text-[#737773]";

/** "Mar 2026 – Present" prints as "Mar 2026 · Present" on the page. */
const period = (p: string) => p.replace(/\s[–-]\s/, " · ");

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section
      id={`work-${label.toLowerCase()}`}
      aria-label={label}
      className="scroll-mt-28 border-t border-[#dfe3dd] pt-6"
    >
      <h2 tabIndex={-1} className={`${MONO_LABEL} outline-none`}>
        {label}
      </h2>
      <div className="mt-8 flex flex-col gap-10">{children}</div>
    </section>
  );
}

/** Date or tag column beside every entry, so titles share one left edge down the page. */
function Meta({ children }: { children: React.ReactNode }) {
  return (
    <p className={`${MONO_LABEL} leading-[1.7] sm:pt-1 [font-variant-numeric:tabular-nums]`}>
      {children}
    </p>
  );
}

const ENTRY_GRID = "grid gap-2 sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:gap-6";

function Entry({ entry }: { entry: TimelineEntry }) {
  const [start, end] = period(entry.period).split(" · ");
  return (
    <article className={ENTRY_GRID}>
      <Meta>
        <span className="sm:whitespace-nowrap">
          {start}
          {end && (
            <>
              {" · "}
              {/* The current role reads in ink, the rest of the history in grey. */}
              <span className={end === "Present" ? "text-[#272a29]" : undefined}>{end}</span>
            </>
          )}
        </span>
      </Meta>
      <div>
        <h3 className="text-[17px] font-medium leading-[1.4] tracking-[-0.01em]">{entry.title}</h3>
        <p className="mt-1 text-[15px] leading-[1.5] text-[#737773]">
          {entry.orgUrl ? (
            <a
              href={entry.orgUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#272a29]"
            >
              {entry.org}
            </a>
          ) : (
            entry.org
          )}
        </p>
        {(entry.summary || entry.description) && (
          <p className="mt-1.5 text-[16px] leading-[1.55] text-[#4d524c]">
            {entry.summary ?? entry.description}
          </p>
        )}
        {entry.bullets && (
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[16px] leading-[1.55] text-[#4d524c] marker:text-[#b8c2b6]">
            {entry.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}
        {entry.links && (
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px] leading-[1.55]">
            {entry.links.map((link) => (
              <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
                {link.label}
                <span className="ml-1 text-[0.85em] text-[#737773]">↗</span>
              </a>
            ))}
          </p>
        )}
      </div>
    </article>
  );
}

/**
 * What a card becomes once you jump into it: the same paper and the card's
 * heading, then the long content the card only hinted at.
 */
export function UnfoldedPage({ card, route, presence, onReturn }: UnfoldedPageProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (presence === "present") heading.current?.focus({ preventScroll: true });
  }, [presence]);

  return (
    <div
      className="pack-page relative z-20 min-h-[100svh] w-full bg-[#f7f8f3] text-[#272a29] transition-opacity duration-[240ms] [transition-timing-function:var(--ease-strong)] data-[presence=entering]:opacity-0 data-[presence=leaving]:opacity-0 data-[presence=leaving]:duration-200"
      data-presence={presence}
    >
      <div className="mx-auto max-w-[48rem] px-6 pb-24">
        <div
          className={`pack-page-bar sticky top-0 z-10 flex items-center justify-between gap-4 bg-[#f7f8f3] pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] ${MONO_LABEL}`}
        >
          <span className="flex items-center gap-2.5">
            <PEMark size={16} />
            <span>{pack.name}</span>
          </span>
          <button
            type="button"
            onClick={onReturn}
            className="press pack-text-action pack-action-type min-h-11 text-[#272a29]"
          >
            {"← "}
            <span className="hidden sm:inline">Back to the cards</span>
            <span className="sm:hidden">Back</span>
          </button>
        </div>

        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-14 text-[32px] font-medium leading-[1.1] tracking-[-0.02em] outline-none sm:text-[40px]"
        >
          {route === "/contact" ? "Write to me." : card.reverseHeading}
        </h1>
        <p className="mt-5 max-w-[34rem] text-[17px] leading-[1.55] sm:text-[18px]">
          {route === "/contact" ? (
            <>
              I read everything and reply from <a href={`mailto:${site.email}`}>{site.email}</a>.
            </>
          ) : (
            (card.pageIntro ?? card.reverseBody).join(" ")
          )}
        </p>

        {route === "/work" && (
          <nav aria-label="Work sections" className={`mt-5 flex flex-wrap gap-x-6 ${MONO_LABEL}`}>
            {["Experience", "Education", "Projects"].map((label) => (
              <a
                key={label}
                href={`#work-${label.toLowerCase()}`}
                className="pack-text-action plain inline-flex min-h-11 items-center"
                onClick={(event) => {
                  // Section shortcuts do not add a history entry between the page and its card.
                  event.preventDefault();
                  const section = document.getElementById(`work-${label.toLowerCase()}`);
                  section?.querySelector("h2")?.focus({ preventScroll: true });
                  section?.scrollIntoView({ block: "start" });
                }}
              >
                {label}
              </a>
            ))}
          </nav>
        )}

        {route === "/work" && (
          <div className="mt-8 flex flex-col gap-12">
            <Section label="Experience">
              {workEntries.map((e) => (
                <Entry key={`${e.org}-${e.period}`} entry={e} />
              ))}
            </Section>
            <Section label="Education">
              {[...educationEntries, ...volunteerEntries].map((e) => (
                <Entry key={`${e.org}-${e.period}`} entry={e} />
              ))}
            </Section>
            <Section label="Projects">
              {projects.map((item) => (
                <article key={item.name} className={ENTRY_GRID}>
                  {/* The date column stays empty: projects have no period, and
                      their tags read as one line under the title. */}
                  <div aria-hidden="true" className="hidden sm:block" />
                  <div>
                    <h3 className="text-[17px] font-medium leading-[1.4] tracking-[-0.01em]">
                      <a href={item.url} target="_blank" rel="noopener noreferrer">
                        {item.name}
                        <span className="ml-1.5 text-[0.85em] text-[#737773]">↗</span>
                      </a>
                    </h3>
                    <p className={`mt-1 ${MONO_LABEL}`}>{item.tags.join(" · ")}</p>
                    <p className="mt-1.5 text-[16px] leading-[1.55] text-[#4d524c]">
                      {item.description}
                    </p>
                  </div>
                </article>
              ))}
            </Section>
          </div>
        )}

        {route === "/contact" && (
          <div className="mt-12 flex flex-col gap-8">
            <ContactForm />
            <p className="text-[15px] leading-[1.55] text-[#737773]">
              I&apos;m also on{" "}
              <a
                href={site.github}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#272a29]"
              >
                GitHub
              </a>{" "}
              and{" "}
              <a
                href={site.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#272a29]"
              >
                LinkedIn
              </a>
              .
            </p>
          </div>
        )}

        <p className="mt-20 border-t border-[#dfe3dd] pt-6">
          <button
            type="button"
            onClick={onReturn}
            className="press pack-text-action pack-action-type min-h-11 text-[#272a29]"
          >
            ← Back to the cards
          </button>
        </p>
      </div>
    </div>
  );
}
