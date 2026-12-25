import { describe, expect, it } from "vitest";
import { ERAS, eraOf, googleCalendarUrl, figureGroups, historicalFigures, historyInMonth, historyOnDay, jantriIcs, jantriRange, monthGrid, nanakshahiDate, observancesBetween, toIcs, upcoming } from "../src/calendar/explorer";
import { HISTORY_EVENTS } from "../src/history/events";

describe("monthGrid", () => {
  it("lays out whole weeks, Sunday first, covering every day of the month", () => {
    const weeks = monthGrid(2026, 12);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]![0]).toBe("2026-11-29"); // 1 December 2026 is a Tuesday
    const days = weeks.flat().filter((d) => d.startsWith("2026-12"));
    expect(days).toHaveLength(31);
    expect(weeks.flat().at(-1)).toBe("2027-01-02");
  });

  it("handles February in a leap year and a month starting on Sunday", () => {
    expect(monthGrid(2028, 2).flat().filter((d) => d.startsWith("2028-02"))).toHaveLength(29);
    expect(monthGrid(2026, 2)[0]![0]).toBe("2026-02-01");
    expect(monthGrid(2026, 2)).toHaveLength(4);
  });
});

describe("history by date", () => {
  it("finds every year's event on a month and day, oldest first", () => {
    const dec22 = historyOnDay("2031-12-22");
    expect(dec22.map((e) => e.id)).toEqual(["guru-gobind-singh-born", "battle-of-chamkaur"]);
  });

  it("returns nothing, rather than a stand-in, on a day with no recorded event", () => {
    const md = new Set(HISTORY_EVENTS.map((e) => e.date.slice(5)));
    const empty = ["01-01", "01-02", "01-03", "01-04", "01-05"].find((d) => !md.has(d))!;
    expect(historyOnDay(`2026-${empty}`)).toEqual([]);
  });

  it("lists a month's anniversaries in day order", () => {
    const june = historyInMonth(6);
    expect(june.length).toBeGreaterThan(3);
    const days = june.map((e) => e.date.slice(5));
    expect([...days].sort()).toEqual(days);
  });
});

describe("the history database", () => {
  it("has unique ids, real dates and a source for every event", () => {
    const ids = HISTORY_EVENTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of HISTORY_EVENTS) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(e.date))).toBe(false);
      expect(e.wiki.length).toBeGreaterThan(2);
      expect(e.summary.length).toBeGreaterThan(30);
    }
  });

  it("only relates events that exist", () => {
    const ids = new Set(HISTORY_EVENTS.map((e) => e.id));
    for (const e of HISTORY_EVENTS) for (const r of e.related ?? []) expect(ids, `${e.id} → ${r}`).toContain(r);
  });

  it("puts every event in exactly one era", () => {
    for (const e of HISTORY_EVENTS) expect(ERAS.filter((era) => e.date >= era.from && e.date <= era.to)).toHaveLength(1);
    expect(eraOf("1699-04-13")).toBe("gurus");
    expect(eraOf("1984-06-06")).toBe("eighties");
  });

  it("gathers the people named across events", () => {
    const ggs = historicalFigures().find((f) => f.name === "Guru Gobind Singh Ji");
    expect(ggs?.events.map((e) => e.id)).toContain("battle-of-chamkaur");
  });

  it("lists the Gurus apart from everyone else", () => {
    const [gurus, sikhs, others] = figureGroups();
    expect(gurus!.figures.map((f) => f.name)).toHaveLength(10);
    expect(gurus!.figures.slice(0, 3).map((f) => f.name)).toEqual(["Guru Nanak Dev Ji", "Guru Angad Dev Ji", "Guru Amar Das Ji"]);
    expect(sikhs!.figures.some((f) => f.name.startsWith("Guru "))).toBe(false);
    expect(others!.figures.map((f) => f.name)).toEqual(["Rajiv Gandhi", "Beant Singh"]);
    expect([gurus, sikhs, others].flatMap((g) => g!.figures)).toHaveLength(historicalFigures().length);
  });
});

describe("the Jantri", () => {
  it("gives Nanakshahi dates only inside the printed years", () => {
    const { from, to } = jantriRange();
    expect(nanakshahiDate(from)?.day).toBe(1);
    expect(nanakshahiDate(to)).not.toBeNull();
    expect(nanakshahiDate("2040-01-01")).toBeNull();
    expect(observancesBetween("2040-01-01", "2040-12-31")).toEqual([]);
  });

  it("lists major days coming up", () => {
    const next = upcoming(jantriRange().from, 5);
    expect(next.length).toBe(5);
    expect(next.every((e) => e.major)).toBe(true);
  });
});

describe("calendar exports", () => {
  it("writes a valid iCalendar file with all-day events and folded lines", () => {
    const ics = toIcs([{ uid: "a", date: "2026-12-26", title: "Shaheedi Dihada Chhote Sahibzade, Mata Gujri Ji; and more", description: "x".repeat(200), remind: true }], "Test", new Date("2026-12-21T00:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261226");
    expect(ics).toContain("DTEND;VALUE=DATE:20261227");
    expect(ics).toContain("SUMMARY:Shaheedi Dihada Chhote Sahibzade\\, Mata Gujri Ji\\; and more");
    expect(ics).toContain("BEGIN:VALARM");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it("folds Gurmukhi without splitting a character", () => {
    const ics = toIcs([{ uid: "p", date: "2026-12-26", title: "ਸ਼ਹੀਦੀ ਦਿਹਾੜਾ ".repeat(8) }], "T", new Date(0));
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain(`SUMMARY:${"ਸ਼ਹੀਦੀ ਦਿਹਾੜਾ ".repeat(8)}`);
  });

  it("exports the whole printed Jantri", () => {
    const ics = jantriIcs(new Date(0));
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(observancesBetween(jantriRange().from, jantriRange().to).length);
  });

  it("builds a Google Calendar link for an all-day event", () => {
    const url = new URL(googleCalendarUrl({ date: "2026-12-31", title: "Test day" }));
    expect(url.searchParams.get("dates")).toBe("20261231/20270101");
    expect(url.searchParams.get("text")).toBe("Test day");
  });
});

import { archiveEntries, relatedEntries, searchArchive, storyThreads } from "../src/calendar/archive";
import type { Edition } from "../src/magazine/edition";

const issue = (date: string, heads: string[], briefs: string[] = []): Edition =>
  ({
    date,
    issue: 1,
    generatedAt: `${date}T06:00:00Z`,
    costUsd: 0,
    articles: heads.map((h, i) => ({ slug: `s${i}`, kicker: "Rights", headline: h, dek: `About ${h}`, paragraphs: [], pullQuote: null, sources: [], tone: "hard", readMinutes: 2 })),
    briefs: briefs.map((h) => ({ kicker: "Community", headline: h, text: "Brief", source: { id: "x", outlet: "Outlet", title: h, url: "https://example.org", publishedAt: null } })),
  }) as unknown as Edition;

describe("the news archive", () => {
  const issues = [
    issue("2026-12-16", ["UK rules out ban on kirpan", "Gurdwara opens in Perth"]),
    issue("2026-12-18", ["Sikh groups question Home Office kirpan review"], ["Langar for students in Leeds"]),
    issue("2026-12-20", ["UK rules out kirpan ban, review continues", "UK rules out ban on kirpan"]),
  ];
  const all = archiveEntries(issues);

  it("keeps each story once, at its first publication day, newest first", () => {
    expect(all.filter((e) => e.headline === "UK rules out ban on kirpan")).toEqual([expect.objectContaining({ published: "2026-12-16" })]);
    expect(all[0]!.published).toBe("2026-12-20");
    expect(all.find((e) => e.kind === "brief")?.source?.name).toBe("Outlet");
  });

  it("searches every word", () => {
    expect(searchArchive(all, "kirpan review").map((e) => e.published)).toEqual(["2026-12-20", "2026-12-18"]);
    expect(searchArchive(all, "perth")).toHaveLength(1);
  });

  it("follows a story across days without joining unrelated ones", () => {
    const threads = storyThreads(all);
    expect(threads).toHaveLength(1);
    expect(threads[0]!.map((e) => e.published)).toEqual(["2026-12-16", "2026-12-18", "2026-12-20"]);
    expect(relatedEntries(all.find((e) => e.headline.includes("Perth"))!, all)).toEqual([]);
  });
});
