/**
 * The news archive behind the calendar: every story Sikhe has published,
 * flattened from the daily issues, with search and a simple way to follow a
 * story across days. Each entry keeps the day it was published; that is
 * never confused with the day an event happened.
 */
import type { Edition } from "../magazine/edition";

export interface ArchiveEntry {
  /** The day Sikhe published it, YYYY-MM-DD. */
  published: string;
  kind: "article" | "brief";
  /** For articles: its page in the issue. */
  slug?: string | undefined;
  headline: string;
  dek: string;
  section: string;
  /** For briefs: the outside publisher it came from. */
  source?: { name: string; url: string } | undefined;
}

/** Every story in the given issues, newest first, a story printed twice kept once (its first printing). */
export function archiveEntries(editions: Edition[]): ArchiveEntry[] {
  const out: ArchiveEntry[] = [];
  const seen = new Set<string>();
  for (const e of [...editions].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const a of e.articles) {
      const key = normal(a.headline);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ published: e.date, kind: "article", slug: a.slug, headline: a.headline, dek: a.dek, section: a.kicker });
    }
    for (const b of e.briefs) {
      const key = normal(b.headline);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ published: e.date, kind: "brief", headline: b.headline, dek: b.text, section: b.kicker, source: b.source ? { name: b.source.outlet, url: b.source.url } : undefined });
    }
  }
  return out.sort((a, b) => b.published.localeCompare(a.published));
}

const normal = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();

const STOP = new Set(
  "a an and are as at be by for from has have in into is it its of on or over says said the their to was were will with after before new sikh sikhs singh kaur punjab punjabi india indian canada canadian uk us community calls call asks ask akal takht guru gurus ji dev gurdwara gurdwaras government report reports mark marks speaks day sahib".split(" "),
);

/** The words that carry a headline's meaning. */
export function keywords(text: string): Set<string> {
  return new Set(
    normal(text)
      .split(" ")
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => w.replace(/(ies|es|s)$/, (m) => (m === "ies" ? "y" : ""))),
  );
}

/** Entries matching every word of a query, in the headline, summary or section. */
export function searchArchive(entries: ArchiveEntry[], query: string): ArchiveEntry[] {
  const words = normal(query).split(" ").filter(Boolean);
  if (!words.length) return entries;
  return entries.filter((e) => {
    const hay = normal(`${e.headline} ${e.dek} ${e.section}`);
    return words.every((w) => hay.includes(w));
  });
}

const shared = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n;
};

/** Other entries about the same story: at least two meaningful headline words in common. Oldest first. */
export function relatedEntries(entry: ArchiveEntry, entries: ArchiveEntry[], min = 2): ArchiveEntry[] {
  const k = keywords(entry.headline);
  return entries
    .filter((e) => e !== entry && e.headline !== entry.headline && shared(k, keywords(e.headline)) >= min)
    .sort((a, b) => a.published.localeCompare(b.published));
}

/**
 * Stories that ran on several days. Each thread starts from the entry most
 * like the others and takes in every entry sharing at least `min` meaningful
 * headline words with it (not chained through others, so unrelated stories
 * aren't joined by a common word). Kept when it spans `minDays` publication
 * days; oldest first, so it reads as the story developed.
 */
export function storyThreads(entries: ArchiveEntry[], minDays = 2, min = 2): ArchiveEntry[][] {
  const keys = entries.map((e) => keywords(e.headline));
  const links = entries.map((_, i) => entries.map((_, j) => (i !== j && shared(keys[i]!, keys[j]!) >= min ? j : -1)).filter((j) => j >= 0));
  const used = new Set<number>();
  const threads: ArchiveEntry[][] = [];
  for (const seed of entries.map((_, i) => i).sort((a, b) => links[b]!.length - links[a]!.length)) {
    if (used.has(seed)) continue;
    const members = [seed, ...links[seed]!.filter((j) => !used.has(j))];
    const group = members.map((i) => entries[i]!);
    if (new Set(group.map((e) => e.published)).size < minDays) continue;
    members.forEach((i) => used.add(i));
    threads.push(group.sort((a, b) => a.published.localeCompare(b.published)));
  }
  return threads.sort((a, b) => b.at(-1)!.published.localeCompare(a.at(-1)!.published) || b.length - a.length);
}
