import type { Shabad, Verse } from "./api";
import { shabadKey, type PageRef } from "./pages";

/** Section headings such as "Pauree:" or "Dhanaasaree, Fourth Mehla:" rather than lines of Gurbani. */
export function isHeading(v: Verse): boolean {
  const t = englishOf(v).trim();
  return t.length > 0 && t.length < 60 && t.endsWith(":");
}

/** The first `n` lines of actual text, skipping headings. */
export function openingLines(verses: Verse[], n: number): Verse[] {
  return verses.filter((v) => !isHeading(v)).slice(0, n);
}

/**
 * The Rahao di tuk: the line marked ਰਹਾਉ, the centre of the shabad. When the
 * line before it closes no numbered pauri (no ॥੧॥ at its end), the two make a
 * couplet and both are taken. Without a Rahao, the opening line.
 */
export function rahaoLines(verses: Verse[]): Verse[] {
  const lines = verses.filter((v) => !isHeading(v));
  const i = lines.findIndex((v) => v.gurmukhi.includes("ਰਹਾਉ"));
  if (i < 0) return lines.slice(0, 1);
  const before = lines[i - 1];
  return before && !/[੦-੯]+\s*॥\s*$/.test(before.gurmukhi) ? [before, lines[i]!] : [lines[i]!];
}

export function englishOf(v: Verse): string {
  return v.translations.find((x) => x.language === "en")?.text ?? "";
}

/** A shabad as a page people can save and discuss: the same one whenever it returns as the Hukamnama. */
export function shabadPage(shabad: Shabad): PageRef {
  const first = openingLines(shabad.verses, 1)[0] ?? shabad.verses[0];
  const meaning = first ? englishOf(first).trim() : "";
  const title = `Ang ${shabad.ang}${meaning ? `: ${meaning}` : ""}`;
  return { key: shabadKey(shabad.shabadId), title: title.length > 150 ? `${title.slice(0, 147).replace(/\s+\S*$/, "")}…` : title, kicker: "Gurbani" };
}
