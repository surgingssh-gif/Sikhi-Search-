/**
 * Puts artwork that was approved in a trial into the issues it was made for,
 * so the daily build uses those exact pictures instead of painting new ones.
 * Stories that already have the art desk's artwork are left alone, unless the
 * approved picture is a new file (-collage.webp) made to replace it.
 */
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Edition, EditionArt } from "@ask-sikhi/core";

interface Approved {
  date: string;
  slug: string;
  prefersArt: boolean;
  art: EditionArt;
}

const read = async <T>(file: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
};

export async function adoptArt(approvedDir: string, editionsDir: string): Promise<number> {
  const approved = (await read<Approved[]>(path.join(approvedDir, "art.json"))) ?? [];
  const latest = await read<Edition>(path.join(editionsDir, "latest.json"));
  let adopted = 0;
  for (const date of new Set(approved.map((a) => a.date))) {
    const file = path.join(editionsDir, `${date}.json`);
    const issue = await read<Edition>(file);
    if (!issue) continue;
    let changed = false;
    for (const piece of approved.filter((a) => a.date === date)) {
      const article = issue.articles.find((a) => a.slug === piece.slug);
      if (!article || article.art?.file === piece.art.file || (article.art?.medium && !piece.art.file.endsWith("-collage.webp"))) continue;
      await mkdir(path.join(editionsDir, date), { recursive: true });
      await cp(path.join(approvedDir, piece.art.file), path.join(editionsDir, piece.art.file));
      Object.assign(article, { art: piece.art, artTried: true }, piece.prefersArt ? { prefersArt: true } : {});
      changed = true;
      adopted++;
    }
    if (!changed) continue;
    await writeFile(file, JSON.stringify(issue));
    if (latest?.date === date) await writeFile(path.join(editionsDir, "latest.json"), JSON.stringify(issue));
  }
  return adopted;
}
