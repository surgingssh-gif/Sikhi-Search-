/**
 * Makes the wording changes the owner approved to stories already published:
 * scripts/wording-changes.json. Each one replaces exact words in one field of
 * one story or brief. Running it again changes nothing, and a change whose
 * words aren't there is skipped, so it is safe on every build. Web addresses,
 * sources and pictures are never touched.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Edition } from "@ask-sikhi/core";

interface WordingChange {
  date: string;
  /** The story, or the brief's place in the issue counting from 0. */
  slug?: string;
  brief?: number;
  /** Such as "headline", "keyPoints.0" or "paragraphs.3.text". */
  field: string;
  from: string;
  to: string;
}

const read = async <T>(file: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
};

function change(piece: unknown, { field, from, to }: WordingChange): boolean {
  const keys = field.split(".");
  const last = keys.pop()!;
  const holder = keys.reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], piece) as Record<string, unknown> | undefined;
  const text = holder?.[last];
  if (typeof text !== "string" || !text.includes(from)) return false;
  holder![last] = text.replace(from, () => to);
  return true;
}

export async function changeWording(changesFile: string, editionsDir: string): Promise<number> {
  const changes = (await read<WordingChange[]>(changesFile)) ?? [];
  const latest = await read<Edition>(path.join(editionsDir, "latest.json"));
  let made = 0;
  for (const date of new Set(changes.map((c) => c.date))) {
    const file = path.join(editionsDir, `${date}.json`);
    const issue = await read<Edition>(file);
    if (!issue) continue;
    const done = changes.filter((c) => c.date === date && change(c.slug ? issue.articles.find((a) => a.slug === c.slug) : issue.briefs[c.brief!], c)).length;
    if (!done) continue;
    made += done;
    await writeFile(file, JSON.stringify(issue));
    if (latest?.date === date) await writeFile(path.join(editionsDir, "latest.json"), JSON.stringify(issue));
    // The list of back issues shows each lead's headline.
    const indexFile = path.join(editionsDir, "index.json");
    const index = await read<{ date: string; headline: string }[]>(indexFile);
    const entry = index?.find((e) => e.date === date);
    if (index && entry && issue.articles[0] && entry.headline !== issue.articles[0].headline) {
      entry.headline = issue.articles[0].headline;
      await writeFile(indexFile, JSON.stringify(index));
    }
  }
  return made;
}
