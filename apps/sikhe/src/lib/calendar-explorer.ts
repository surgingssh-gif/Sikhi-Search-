import {
  addDays,
  archiveEntries,
  googleCalendarUrl,
  historyOnDay,
  METHOD,
  nanakshahiDate,
  observancesBetween,
  toIcs,
  type ArchiveEntry,
  type IcsItem,
} from "@ask-sikhi/core/calendar";
import type { CalendarEvent, Edition } from "@ask-sikhi/core";
import type { HistoryEvent } from "@ask-sikhi/core/history";
import { useQueries } from "@tanstack/react-query";
import { Linking, Platform, Share } from "react-native";
import { getJson, useEditions } from "./api";

export * from "@ask-sikhi/core/calendar";

/** Where the site lives on its host, such as "/Sikhi-Search-" on GitHub Pages. */
const BASE = (process.env.EXPO_PUBLIC_BASE_URL ?? "").replace(/\/$/, "");

/** The address of the calendar feed the hourly build publishes, or null where there is none to point at. */
export function feedUrl(): string | null {
  const site = process.env.EXPO_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? (Platform.OS === "web" && typeof window !== "undefined" ? `${window.location.origin}${BASE}` : null);
  return site ? `${site}/data/sikh-calendar.ics` : null;
}

/** The same feed as a link calendar apps subscribe to, so it stays up to date. */
export const subscribeUrl = (url: string) => url.replace(/^https?:/, "webcal:");

/** Saves a calendar file: a download on the web, the share sheet on a phone. */
export async function saveIcs(fileName: string, text: string): Promise<void> {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return;
  }
  await Share.share({ title: fileName, message: text });
}

export const openGoogle = (item: { date: string; title: string; description?: string }) => Linking.openURL(googleCalendarUrl(item));

export const observanceIcs = (e: CalendarEvent): IcsItem => ({
  uid: `${e.id}-${e.date}`,
  date: e.date,
  title: e.en,
  description: `${e.pa} · ${e.ns}. ${e.category === "sangrand" ? METHOD.sangrand : METHOD.jantri}`,
  remind: true,
});

export const historyIcs = (e: HistoryEvent, on: string): IcsItem => ({
  uid: `hist-${e.id}-${on.slice(0, 4)}`,
  date: on,
  title: `${e.title} (${e.date.slice(0, 4)})`,
  description: `${e.summary} Source: https://en.wikipedia.org/wiki/${encodeURIComponent(e.wiki.replace(/ /g, "_"))}`,
});

/** One file with a single event in it. */
export const singleIcs = (item: IcsItem) => toIcs([item], item.title);

/** Everything on a day: Jantri observances and history anniversaries. */
export function dayContents(date: string) {
  return { observances: observancesBetween(date, date), history: historyOnDay(date), ns: nanakshahiDate(date) };
}

/** The issues published between two days (inclusive), loaded as needed, and the stories in them. */
export function useArchive(from: string, to: string, cap = 45) {
  const { data: list, isPending: listPending } = useEditions();
  const dates = (list ?? []).filter((e) => e.date >= from && e.date <= to).slice(0, cap).map((e) => e.date);
  const results = useQueries({
    queries: dates.map((date) => ({ queryKey: ["edition", date], queryFn: () => getJson<Edition>(`/v1/editions/${date}`), staleTime: 60 * 60_000 })),
  });
  const editions = results.map((r) => r.data).filter((e): e is Edition => !!e);
  const firstIssue = list?.length ? list[list.length - 1]!.date : null;
  return {
    entries: archiveEntries(editions) as ArchiveEntry[],
    loading: listPending || results.some((r) => r.isPending),
    firstIssue,
    latestIssue: list?.[0]?.date ?? null,
    issueDates: new Set((list ?? []).map((e) => e.date)),
  };
}

/** "Week of", "Month of" and so on, as date ranges around a day. */
export function rangeAround(date: string, span: "day" | "week" | "month" | "year" | "all"): [string, string] {
  if (span === "day") return [date, date];
  if (span === "week") return [addDays(date, -3), addDays(date, 3)];
  if (span === "month") return [`${date.slice(0, 7)}-01`, `${date.slice(0, 7)}-31`];
  if (span === "year") return [`${date.slice(0, 4)}-01-01`, `${date.slice(0, 4)}-12-31`];
  return ["0000-01-01", "9999-12-31"];
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Reads a typed date: "2026-12-26", "26 December 1704", "Dec 26, 1704", "26/12/1704". Null if it isn't one. */
export function parseDate(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,/g, " ").replace(/\s+/g, " ");
  const pad = (n: number) => String(n).padStart(2, "0");
  const valid = (y: number, m: number, d: number) => {
    if (y < 1 || m < 1 || m > 12 || d < 1) return null;
    const dt = new Date(Date.UTC(2000, m - 1, d));
    if (dt.getUTCMonth() !== m - 1 && !(m === 2 && d === 29)) return null;
    if (d > 31) return null;
    return `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
  };
  let m = /^(\d{3,4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return valid(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{3,4})$/.exec(t);
  if (m) return valid(+m[3]!, +m[2]!, +m[1]!);
  const month = (w: string) => MONTHS.findIndex((n) => w.length >= 3 && n.startsWith(w)) + 1;
  m = /^(\d{1,2}) ([a-z]+) (\d{3,4})$/.exec(t);
  if (m && month(m[2]!)) return valid(+m[3]!, month(m[2]!), +m[1]!);
  m = /^([a-z]+) (\d{1,2}) (\d{3,4})$/.exec(t);
  if (m && month(m[1]!)) return valid(+m[3]!, month(m[1]!), +m[2]!);
  return null;
}

/** Long, readable form of a day in any year: "Saturday, 26 December 2026". */
export function longDay(date: string, weekday = true): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  const day = dt.toLocaleDateString("en-GB", { weekday: weekday ? "long" : undefined, day: "numeric", month: "long", timeZone: "UTC" });
  return `${day} ${y}`;
}

/** "26 December", no year. */
export const dayMonth = (date: string) => longDay(`2000-${date.slice(5)}`, false).replace(/ 2000$/, "");

const PUNJAB = /\b(punjab|amritsar|ludhiana|jalandhar|patiala|chandigarh|bathinda|mohali|moga|gurdaspur|ferozepur|hoshiarpur|sangrur|tarn taran|akal takht|sgpc|darbar sahib)\b/i;
export const isPunjab = (text: string) => PUNJAB.test(text);
