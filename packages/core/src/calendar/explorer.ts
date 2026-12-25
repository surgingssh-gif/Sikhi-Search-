/**
 * The calendar explorer: month grids, what falls on a day, historical eras,
 * the calendar systems' differences explained, and exports to other
 * calendars (ICS and Google Calendar links). Built only on the printed SGPC
 * Jantri and the source-checked history events; nothing here computes or
 * guesses a religious date.
 */
import { HISTORY_EVENTS, type HistoryEvent } from "../history/events";
import { calendarEvents, jantriCoversUntil, nanakshahiDate, type CalendarEvent } from "./jantri";
import { JANTRI_YEARS } from "./jantri-data";

const DAY = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => iso(utc(date) + days * DAY);

/** The weeks of a month for a grid, Sunday first; days outside the month are included to fill the weeks. */
export function monthGrid(year: number, month: number): string[][] {
  const first = Date.UTC(year, month - 1, 1);
  const start = first - new Date(first).getUTCDay() * DAY;
  const last = Date.UTC(year, month, 0);
  const weeks: string[][] = [];
  for (let t = start; t <= last || weeks.length === 0 || weeks[weeks.length - 1]!.length < 7; t += DAY) {
    if (!weeks.length || weeks[weeks.length - 1]!.length === 7) {
      if (t > last) break;
      weeks.push([]);
    }
    weeks[weeks.length - 1]!.push(iso(t));
  }
  return weeks;
}

/** Jantri observances between two dates, inclusive. Empty outside the printed years. */
export const observancesBetween = (from: string, to: string): CalendarEvent[] => calendarEvents(from, to);

/** History events that happened on this month and day, in any year, oldest first. */
export function historyOnDay(date: string, events: HistoryEvent[] = HISTORY_EVENTS): HistoryEvent[] {
  const md = date.slice(5);
  return events.filter((e) => e.date.slice(5) === md).sort((a, b) => a.date.localeCompare(b.date));
}

/** History events whose anniversary falls in a month (1–12), by day. */
export function historyInMonth(month: number, events: HistoryEvent[] = HISTORY_EVENTS): HistoryEvent[] {
  const mm = String(month).padStart(2, "0");
  return events.filter((e) => e.date.slice(5, 7) === mm).sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5)) || a.date.localeCompare(b.date));
}

/** Eras of Sikh history, by date range. Every event falls in exactly one. */
export const ERAS = [
  { id: "gurus", name: "The Gurus", from: "1469-01-01", to: "1708-12-31", note: "From Guru Nanak Dev Ji's birth to Guru Gobind Singh Ji passing the Guruship to Sri Guru Granth Sahib Ji." },
  { id: "misls", name: "Banda Singh and the Misls", from: "1709-01-01", to: "1798-12-31", note: "Banda Singh Bahadur's campaigns, persecution, the Ghallugharas and the rise of the Sikh confederacies." },
  { id: "empire", name: "The Sikh Empire", from: "1799-01-01", to: "1849-12-31", note: "Maharaja Ranjit Singh's state, the Anglo-Sikh wars and the annexation of Punjab." },
  { id: "reform", name: "Colonial Punjab and reform", from: "1850-01-01", to: "1946-12-31", note: "Singh Sabhas, the Gurdwara Reform Movement, the Ghadar movement, early migration and the freedom struggle." },
  { id: "partition", name: "Partition and the new Punjab", from: "1947-01-01", to: "1977-12-31", note: "Partition, resettlement, the Punjabi Suba movement and the creation of today's Punjab." },
  { id: "eighties", name: "1978 to 1995", from: "1978-01-01", to: "1995-12-31", note: "The Dharam Yudh Morcha, 1984 and its aftermath, and the conflict years in Punjab." },
  { id: "today", name: "The global Panth", from: "1996-01-01", to: "2100-12-31", note: "Civil rights in the diaspora, political representation, and Punjab's recent history." },
] as const;
export type EraId = (typeof ERAS)[number]["id"];
export const eraOf = (date: string): EraId => ERAS.find((e) => date >= e.from && date <= e.to)?.id ?? "today";

/** The people named across the history events, with how many events each appears in. */
export function historicalFigures(events: HistoryEvent[] = HISTORY_EVENTS): { name: string; events: HistoryEvent[] }[] {
  const by = new Map<string, HistoryEvent[]>();
  for (const e of events) for (const p of e.people ?? []) by.set(p, [...(by.get(p) ?? []), e]);
  return [...by].map(([name, evs]) => ({ name, events: evs.sort((a, b) => a.date.localeCompare(b.date)) })).sort((a, b) => a.events[0]!.date.localeCompare(b.events[0]!.date));
}

const GURUS = ["Guru Nanak Dev Ji", "Guru Angad Dev Ji", "Guru Amar Das Ji", "Guru Ram Das Ji", "Guru Arjan Dev Ji", "Guru Hargobind Sahib Ji", "Guru Har Rai Ji", "Guru Har Krishan Ji", "Guru Tegh Bahadur Ji", "Guru Gobind Singh Ji"];

/** Sikhs the events are about. Anyone not named here or above is listed as connected to an event, not as a figure of Sikh history. */
const SIKH_FIGURES = new Set([
  "Baba Buddha Ji",
  "Sahibzada Baba Ajit Singh Ji",
  "Sahibzada Baba Jujhar Singh Ji",
  "Maharaja Duleep Singh",
  "Bhagat Singh Thind",
  "Harchand Singh Longowal",
  "Piara Khabra",
  "Balbir Singh Sodhi",
  "Gurbaj Singh Multani",
  "Harjit Sajjan",
  "Jagmeet Singh",
]);

export type FigureGroup = { id: "gurus" | "sikhs" | "others"; label: string; figures: ReturnType<typeof historicalFigures> };

/** The same people in three groups: the Gurus in the order of Gurgaddi, Sikh figures, and others connected to events. */
export function figureGroups(events: HistoryEvent[] = HISTORY_EVENTS): FigureGroup[] {
  const all = historicalFigures(events);
  const gurus = GURUS.flatMap((g) => all.filter((f) => f.name === g));
  const sikhs = all.filter((f) => SIKH_FIGURES.has(f.name));
  const groups: FigureGroup[] = [
    { id: "gurus", label: "The Gurus", figures: gurus },
    { id: "sikhs", label: "Sikh figures", figures: sikhs },
    { id: "others", label: "Others connected to events", figures: all.filter((f) => !gurus.includes(f) && !sikhs.includes(f)) },
  ];
  return groups.filter((g) => g.figures.length);
}

/** The next observances from a date, for "coming up". */
export function upcoming(from: string, count = 8, majorOnly = true): CalendarEvent[] {
  return calendarEvents(from, addDays(from, 400)).filter((e) => !majorOnly || e.major).slice(0, count);
}

/** The range the printed Jantris cover. */
export const jantriRange = () => ({ from: JANTRI_YEARS.reduce((a, b) => (a.sangrands.Chet < b.sangrands.Chet ? a : b)).sangrands.Chet, to: jantriCoversUntil() });

/**
 * How each kind of date is worked out, shown beside it. Sikh institutions do
 * not all keep the same calendar; this says which one a date comes from
 * rather than presenting one as the only one.
 */
export const METHOD = {
  jantri:
    "From the Nanakshahi Jantri printed by the SGPC, Sri Amritsar. Since 2010 the SGPC calendar sets most Gurpurabs by the lunar (Bikrami) calendar, so their Gregorian dates move each year; some gurdwaras, many of them outside India, follow the original 2003 Nanakshahi calendar's fixed solar dates instead, so your gurdwara may mark this day on a different date.",
  sangrand: "The first day of the solar month as printed in the SGPC Jantri. Month lengths change from year to year, so Sangrand does not fall on the same Gregorian date every year.",
  history:
    "The date the event happened, in the Gregorian calendar, as given in the cited source. It is an anniversary of the event, not a religious observance; for the Gurus' lives, the observance is usually kept on a lunar date instead.",
} as const;

/** The calendar systems, for the explainer. Plain statements with their sources. */
export const CALENDAR_SYSTEMS = [
  {
    name: "Bikrami (lunisolar)",
    text: "The traditional calendar of Punjab. Months follow the moon, and most Gurpurabs have long been fixed to lunar days, such as Katak Puranmashi for Guru Nanak Dev Ji's Gurpurab, so they move against the Gregorian calendar each year.",
    source: { title: "Vikram Samvat", url: "https://en.wikipedia.org/wiki/Vikram_Samvat" },
  },
  {
    name: "Original Nanakshahi (2003)",
    text: "A solar calendar devised by Pal Singh Purewal and adopted by the SGPC in 2003, with months of fixed length and Gurpurabs on fixed Gregorian dates. Many gurdwaras in the diaspora, and the Pakistan Sikh Gurdwara Prabandhak Committee, continued to follow it after 2010.",
    source: { title: "Nanakshahi calendar", url: "https://en.wikipedia.org/wiki/Nanakshahi_calendar" },
  },
  {
    name: "Amended Nanakshahi (SGPC, since 2010)",
    text: "In 2010 the SGPC amended the calendar, returning most Gurpurabs and the start of months to Bikrami reckoning while keeping the Nanakshahi name and year count. This is the Jantri Sikhe's dates come from.",
    source: { title: "Nanakshahi calendar", url: "https://en.wikipedia.org/wiki/Nanakshahi_calendar" },
  },
] as const;

// ——— Exports to other calendars ———

const icsDate = (d: string) => d.replace(/-/g, "");
const icsEscape = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lines over 75 octets are folded, as RFC 5545 requires. */
const bytes = (t: string) => new TextEncoder().encode(t).length;
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (bytes(rest) > 75) {
    let cut = 75;
    while (bytes(rest.slice(0, cut)) > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join("\r\n");
};

export interface IcsItem {
  uid: string;
  date: string;
  title: string;
  description?: string;
  url?: string;
  /** Remind the day before at 6 pm local time. */
  remind?: boolean;
}

/** An iCalendar file of all-day events. */
export function toIcs(items: IcsItem[], name = "Sikh calendar (Sikhe)", stamp = new Date()): string {
  const now = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sikhe//Sikh calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${icsEscape(name)}`, "X-PUBLISHED-TTL:P1D"];
  for (const it of items) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${it.uid}@sikhe`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${icsDate(it.date)}`,
      `DTEND;VALUE=DATE:${icsDate(addDays(it.date, 1))}`,
      `SUMMARY:${icsEscape(it.title)}`,
      "TRANSP:TRANSPARENT",
    );
    if (it.description) lines.push(`DESCRIPTION:${icsEscape(it.description)}`);
    if (it.url) lines.push(`URL:${it.url}`);
    if (it.remind) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(it.title)}`, "TRIGGER:-PT6H", "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Every observance in the printed Jantris as a calendar file, for subscribing. */
export function jantriIcs(stamp = new Date()): string {
  const { from, to } = jantriRange();
  return toIcs(
    observancesBetween(from, to).map((e) => ({
      uid: `${e.id}-${e.date}`,
      date: e.date,
      title: e.en,
      description: `${e.pa} · ${e.ns}. ${e.category === "sangrand" ? METHOD.sangrand : METHOD.jantri}`,
      remind: e.major,
    })),
    "Sikh calendar (Sikhe)",
    stamp,
  );
}

/** A link that opens Google Calendar with an all-day event filled in. */
export function googleCalendarUrl(item: { date: string; title: string; description?: string }): string {
  const q = new URLSearchParams({ action: "TEMPLATE", text: item.title, dates: `${icsDate(item.date)}/${icsDate(addDays(item.date, 1))}`, details: item.description ?? "" });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export { nanakshahiDate };
export * from "./observed";
export * from "./archive";
