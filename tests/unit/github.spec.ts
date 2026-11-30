import { expect, test } from "@playwright/test";
import { parseContributions, type ContributionData } from "../../lib/github";
import {
  countFromLabel,
  dayOf,
  monthLabels,
  rangeLabel,
  rangeWeeks,
  toSnapshot,
} from "../../lib/pack/github-card";

/** YYYY-MM-DD, `n` days after 2025-01-05 (a Sunday), as calendar dates. */
const day = (n: number) => new Date(Date.UTC(2025, 0, 5 + n)).toISOString().slice(0, 10);

/** The markup the public calendar uses, reduced to what the parser reads. */
function calendarHtml(levels: number[], labels: (string | null)[]): string {
  const cells = levels
    .map(
      (level, i) =>
        `<td tabindex="0" data-ix="${i}" aria-selected="false" data-date="${day(i)}" id="contribution-day-component-${i}" data-level="${level}" role="gridcell" class="ContributionCalendar-day"></td>`,
    )
    .join("\n");
  const tips = labels
    .map((label, i) =>
      label === null
        ? ""
        : `<tool-tip id="tooltip-${i}" for="contribution-day-component-${i}" popover="manual" class="sr-only position-absolute">${label}</tool-tip>`,
    )
    .join("\n");
  return `<h2 class="f4 text-normal mb-2">\n  1,234\n  contributions\n  in the last year\n</h2>\n<table>${cells}</table>${tips}`;
}

test.describe("GitHub data path", () => {
  test("the public calendar parses: total, days in date order, tooltips by cell", () => {
    const html = calendarHtml(
      [0, 2, 4],
      ["No contributions on January 5th.", "3 contributions on January 6th.", null],
    );
    const data = parseContributions(html);
    expect(data).not.toBeNull();
    expect(data!.total).toBe("1,234");
    expect(data!.days.map((d) => d.date)).toEqual([day(0), day(1), day(2)]);
    expect(data!.days.map((d) => d.level)).toEqual([0, 2, 4]);
    expect(data!.days[1].label).toBe("3 contributions on January 6th.");
    expect(data!.days[2].label).toBeUndefined();
  });

  test("a page without the calendar gives null, not an empty snapshot", () => {
    expect(parseContributions("<html><body>Rate limited</body></html>")).toBeNull();
    expect(parseContributions("<h2>12 contributions</h2>")).toBeNull();
  });

  test("counts read back from the labels the server writes", () => {
    expect(countFromLabel("3 contributions on July 14th.")).toBe(3);
    expect(countFromLabel("1 contribution on July 14th.")).toBe(1);
    expect(countFromLabel("1,024 contributions on July 14th.")).toBe(1024);
    expect(countFromLabel("No contributions on July 14th.")).toBe(0);
    expect(countFromLabel(undefined)).toBeNull();
    expect(countFromLabel("Something else")).toBeNull();
  });

  test("a snapshot is the last 52 weeks; every cell maps back to its day", () => {
    const n = 371;
    const data: ContributionData = {
      total: "783",
      days: Array.from({ length: n }, (_, i) => ({
        date: day(i),
        level: i % 5,
        count: i % 3 === 0 ? i % 7 : undefined,
        label: i % 3 === 0 ? undefined : i % 2 ? `${i % 9} contributions on that day.` : undefined,
      })),
    };
    const snap = toSnapshot(data)!;
    expect(snap.weeks).toHaveLength(52);
    expect(snap.weeks.every((w) => w.length === 7)).toBe(true);
    expect(snap.start).toBe(day(n - 364));
    for (let w = 0; w < 52; w++) {
      for (let d = 0; d < 7; d++) {
        const i = n - 364 + w * 7 + d;
        expect(dayOf(snap, w, d)).toBe(day(i));
        expect(snap.weeks[w][d]).toBe(i % 5);
        // Exact counts win; labels fill in; nothing is ever invented.
        const expected = i % 3 === 0 ? i % 7 : i % 2 ? i % 9 : null;
        expect(snap.counts[w][d]).toBe(expected);
      }
    }
  });

  test("the two half years cover the year, and their labels name a year end", () => {
    const data: ContributionData = {
      total: "1",
      days: Array.from({ length: 364 }, (_, i) => ({ date: day(i), level: 0 })),
    };
    const snap = toSnapshot(data)!;
    expect(rangeWeeks(snap, 0)).toEqual({ offset: 26, count: 26 });
    expect(rangeWeeks(snap, 1)).toEqual({ offset: 0, count: 26 });
    // 2025-01-05 + 51 weeks + 6 days = 2026-01-03: the latest half year crosses into 2026.
    expect(rangeLabel(snap, 0)).toBe("6 Jul 2025 to 3 Jan 2026");
    expect(rangeLabel(snap, 1)).toBe("5 Jan to 5 Jul 2025");
    // A column is named by its first day (a Sunday): the earlier half year's
    // last column starts on 29 June, so July gets no label of its own.
    const months = monthLabels(snap, 1);
    expect(months[0]).toEqual({ week: 0, label: "Jan" });
    expect(months.map((m) => m.label)).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun"]);
  });
});
