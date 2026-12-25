/**
 * Search over everything Sikhe has published. The daily build writes one
 * small file with each article's headline, summary and the words of its text;
 * the app downloads it when a reader first searches, and searches it there.
 * No other dependencies, so the app can use it without the model clients.
 */
import type { Edition } from "./edition";

export interface SearchEntry {
  /** The issue it ran in, YYYY-MM-DD. */
  date: string;
  slug: string;
  headline: string;
  dek: string;
  kicker: string;
  place: string | null;
  /** The other words of its text, each once. */
  words: string;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const wordsOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    // "U.S." and "H.Res." read as one word.
    .replace(/\b(\p{L})\.(?=\p{L}\b)/gu, "$1")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);

/** Words that say nothing about what is being looked for. */
const SMALL = new Set("a an and are as at be by did do does for from had has have how in is it its news of on or story that the their this to was were what when where which who why with about".split(" "));

export function searchEntries(editions: Edition[]): SearchEntry[] {
  return editions
    .flatMap((e) =>
      e.articles.map((a) => {
        const shown = new Set(wordsOf(`${a.headline} ${a.dek} ${a.kicker}`));
        const body = new Set(wordsOf(a.paragraphs.map((p) => p.text).join(" ")).filter((w) => w.length > 1 && !SMALL.has(w) && !shown.has(w)));
        return { date: e.date, slug: a.slug, headline: a.headline, dek: a.dek, kicker: a.kicker, place: a.place !== undefined ? a.place : (a.sources[0]?.place ?? null), words: [...body].join(" ") };
      }),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Whether a word answers a query word: the same, its plural, or the start of it. Short words and numbers must match exactly. */
const answers = (word: string, q: string) => {
  if (word === q) return true;
  if (q.length <= 3 || /^\d+$/.test(q)) return false;
  const stem = q.length > 4 ? q.replace(/s$/, "") : q;
  return word.startsWith(stem);
};

export interface Searchable {
  /** YYYY-MM-DD: its month and year can be searched too. */
  date: string;
  headline: string;
  dek: string;
  labels: string;
  words: string;
}

/**
 * How well something matches: 0 unless every meaningful word of the query is
 * in it, and more when the words are in the headline than deep in the text.
 */
export function matchScore(item: Searchable, query: string): number {
  const all = wordsOf(query);
  const asked = all.filter((w) => !SMALL.has(w));
  if (!asked.length) return 0;
  const headline = wordsOf(item.headline);
  const dek = wordsOf(item.dek);
  const labels = wordsOf(item.labels);
  const when = [item.date.slice(0, 4), MONTHS[Number(item.date.slice(5, 7)) - 1] ?? ""];
  const body = item.words.split(" ");
  let score = 0;
  for (const q of asked) {
    const hit = (list: string[]) => list.some((w) => answers(w, q));
    const best = hit(headline) ? 6 : hit(dek) ? 3 : hit(labels) ? 3 : hit(when) ? 2 : hit(body) ? 1 : 0;
    if (!best) return 0;
    score += best;
  }
  // The words together, as typed, in the headline or summary.
  if (asked.length > 1 && `${headline.join(" ")} | ${dek.join(" ")}`.includes(all.join(" "))) score += 6;
  return score / asked.length;
}

/** The best matches first; among equals, the newest. */
export function searchStories(entries: SearchEntry[], query: string): SearchEntry[] {
  return entries
    .map((e) => ({ e, score: matchScore({ date: e.date, headline: e.headline, dek: e.dek, labels: `${e.kicker} ${e.place ?? ""}`, words: e.words }, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => Math.round(b.score) - Math.round(a.score) || b.e.date.localeCompare(a.e.date))
    .map((r) => r.e);
}
