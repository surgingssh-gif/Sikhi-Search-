/**
 * Makes the wording changes the owner approved to stories already published:
 * scripts/wording-changes.json. Each one replaces exact words in one field of
 * one story or brief. Running it again changes nothing, and a change whose
 * words aren't there is skipped, so it is safe on every build. Web addresses,
 * sources and pictures are never touched. An entry can instead put right where
 * a story happened ("place", which redraws its map) or take a story down
 * ("remove").
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Edition } from "@ask-sikhi/core";
import { drawMap, mapPlaceOf } from "@ask-sikhi/core/art";

interface StoryFix {
  date: string;
  slug: string;
  /** The town where the story happened. */
  place?: string;
  /** Takes the story down. */
  remove?: true;
}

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

async function fix(issue: Edition, { slug, place, remove }: StoryFix, editionsDir: string): Promise<boolean> {
  const story = issue.articles.find((a) => a.slug === slug);
  if (!story) return false;
  if (remove) {
    issue.articles = issue.articles.filter((a) => a !== story);
    return true;
  }
  if (!place || story.place === place) return false;
  const at = mapPlaceOf({ ...story, place });
  if (!at) throw new Error(`${place} isn't a town the maps know.`);
  const file = `${issue.date}/${slug}-map.svg`;
  await mkdir(path.join(editionsDir, issue.date), { recursive: true });
  await writeFile(path.join(editionsDir, file), drawMap(at));
  story.place = place;
  story.map = { file, alt: `A map showing where ${at.name} is.`, caption: at.name };
  return true;
}

export async function changeWording(changesFile: string, editionsDir: string): Promise<number> {
  const changes = (await read<(WordingChange | StoryFix)[]>(changesFile)) ?? [];
  const latest = await read<Edition>(path.join(editionsDir, "latest.json"));
  let made = 0;
  for (const date of new Set(changes.map((c) => c.date))) {
    const file = path.join(editionsDir, `${date}.json`);
    const issue = await read<Edition>(file);
    if (!issue) continue;
    let done = 0;
    for (const c of changes.filter((c) => c.date === date)) {
      if ("field" in c ? change(c.slug ? issue.articles.find((a) => a.slug === c.slug) : issue.briefs[c.brief!], c) : await fix(issue, c, editionsDir)) done++;
    }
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
