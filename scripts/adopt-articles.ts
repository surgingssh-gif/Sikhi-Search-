/**
 * Puts articles that were written again and approved in a trial into the
 * issues they belong to. Only the words and their sources change: the
 * address, pictures and place in the issue stay as they are.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Edition, EditionArticle } from "@ask-sikhi/core";

export interface ApprovedArticle {
  date: string;
  slug: string;
  article: EditionArticle;
}

const read = async <T>(file: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
};

export async function adoptArticles(approvedFile: string, editionsDir: string): Promise<number> {
  const approved = (await read<ApprovedArticle[]>(approvedFile)) ?? [];
  const latest = await read<Edition>(path.join(editionsDir, "latest.json"));
  let adopted = 0;
  for (const date of new Set(approved.map((a) => a.date))) {
    const file = path.join(editionsDir, `${date}.json`);
    const issue = await read<Edition>(file);
    if (!issue) continue;
    const before = JSON.stringify(issue);
    for (const { slug, article } of approved.filter((a) => a.date === date)) {
      const old = issue.articles.find((a) => a.slug === slug);
      if (!old) continue;
      const { headline, banner, dek, keyPoints, paragraphs, pullQuote, sources, readMinutes } = article;
      const was = JSON.stringify(old);
      Object.assign(old, { headline, banner, dek, keyPoints, paragraphs, pullQuote, sources, readMinutes });
      if (JSON.stringify(old) !== was) adopted++;
    }
    const after = JSON.stringify(issue);
    if (after === before) continue;
    await writeFile(file, after);
    if (latest?.date === date) await writeFile(path.join(editionsDir, "latest.json"), after);
    // The list of back issues shows each lead's headline.
    const indexFile = path.join(editionsDir, "index.json");
    const index = await read<{ date: string; headline: string }[]>(indexFile);
    const entry = index?.find((e) => e.date === date);
    if (index && entry && entry.headline !== issue.articles[0]!.headline) {
      entry.headline = issue.articles[0]!.headline;
      await writeFile(indexFile, JSON.stringify(index));
    }
  }
  return adopted;
}
