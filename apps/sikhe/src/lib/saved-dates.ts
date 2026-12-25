import AsyncStorage from "@react-native-async-storage/async-storage";
import { observedOn } from "@ask-sikhi/core/calendar";
import { useQuery, useQueryClient } from "@tanstack/react-query";

/**
 * Dates a reader keeps: observances and history anniversaries. They stay on
 * this device (the browser's storage on the web), so no account is needed and
 * nothing is sent anywhere.
 */
export interface SavedDate {
  /** "obs:<jantri id>:<date>" for an observance, "hist:<event id>" for an anniversary. */
  key: string;
  title: string;
  /** For an observance, its date this year; for an anniversary, the original date. */
  date: string;
  kind: "observance" | "history";
}

const KEY = "sikhe.saved-dates";

export async function loadSaved(): Promise<SavedDate[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as SavedDate[]) : [];
    return Array.isArray(list) ? list.filter((s) => typeof s?.key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date)) : [];
  } catch {
    return [];
  }
}

export function useSavedDates() {
  const client = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["saved-dates"], queryFn: loadSaved, staleTime: Infinity });
  const write = async (next: SavedDate[]) => {
    client.setQueryData(["saved-dates"], next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  };
  return {
    saved: data,
    isSaved: (key: string) => data.some((s) => s.key === key),
    toggle: (item: SavedDate) => write(data.some((s) => s.key === item.key) ? data.filter((s) => s.key !== item.key) : [...data, item].sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5)))),
    remove: (key: string) => write(data.filter((s) => s.key !== key)),
  };
}

/** The next day a saved date falls on, from `today`: the observance's own date, or the anniversary's next occurrence: the SGPC calendar's day where it marks the event. */
export function nextOccurrence(s: SavedDate, today: string): string | null {
  if (s.kind === "observance") return s.date >= today ? s.date : null;
  const year = Number(today.slice(0, 4));
  const md = s.date.slice(5) === "02-29" ? "03-01" : s.date.slice(5);
  const id = s.key.replace(/^hist:/, "");
  const days = [year - 1, year, year + 1].map((y) => observedOn(id, `${y}-${md}`) ?? `${y}-${md}`).sort();
  return days.find((d) => d >= today) ?? `${year + 1}-${md}`;
}
