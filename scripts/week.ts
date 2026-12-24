/**
 * The two files behind the This Week page, written into the editions folder:
 * week.json, the week's most important stories, chosen again only when there
 * is a new issue; and search.json, for searching every article.
 *
 * On its own it tries them on the published issues without publishing anything:
 *   npx tsx scripts/week.ts out-dir [last days of weeks to try, YYYY-MM-DD...]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AnthropicJsonLlm, pickWeek, searchEntries, type Edition, type EditionSummary, type JsonLlm, type Week } from "@ask-sikhi/core";

const readJson = async <T>(file: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
};

export async function readEditions(dir: string): Promise<Edition[]> {
  const index = (await readJson<EditionSummary[]>(path.join(dir, "index.json"))) ?? [];
  return (await Promise.all(index.map((e) => readJson<Edition>(path.join(dir, `${e.date}.json`))))).filter((e): e is Edition => !!e);
}

export async function updateSearch(dir: string): Promise<number> {
  const entries = searchEntries(await readEditions(dir));
  await writeFile(path.join(dir, "search.json"), JSON.stringify(entries));
  return entries.length;
}

export async function updateWeek(dir: string, llm: JsonLlm, log: (m: string) => void, until = "9999"): Promise<Week | null> {
  const editions = (await readEditions(dir)).filter((e) => e.date <= until);
  const file = path.join(dir, "week.json");
  const old = await readJson<Week>(file);
  const newest = editions.map((e) => e.date).sort().at(-1);
  // A week chosen before there was a briefing is chosen again, once.
  if (until === "9999" && old && old.to === newest && old.briefing !== undefined) return old;
  const picked = await pickWeek(editions, llm, log);
  if (!picked) return old;
  await writeFile(file, JSON.stringify(picked.week));
  log(`The week to ${picked.week.to}: ${picked.week.stories.length} stories, for $${picked.costUsd.toFixed(4)}.`);
  return picked.week;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const SITE = "https://sikhe.org/data/editions";
  const [out = "week-trial", ...ends] = process.argv.slice(2);
  await mkdir(out, { recursive: true });
  const index = (await (await fetch(`${SITE}/index.json`)).json()) as EditionSummary[];
  await writeFile(path.join(out, "index.json"), JSON.stringify(index));
  await Promise.all(index.map(async (e) => writeFile(path.join(out, `${e.date}.json`), await (await fetch(`${SITE}/${e.date}.json`)).text())));
  console.log(`${await updateSearch(out)} articles can be searched.`);
  if (process.env.ANTHROPIC_API_KEY) {
    const llm = new AnthropicJsonLlm({});
    const editions = await readEditions(out);
    // The newest week last, so its file is the one kept.
    for (const end of [...ends, index[0]!.date]) {
      const week = await updateWeek(out, llm, console.log, end);
      for (const [n, s] of (week?.stories ?? []).entries()) console.log(`WEEK ${end} ${n + 1}. ${editions.find((e) => e.date === s.date)?.articles.find((a) => a.slug === s.slug)?.headline} | ${s.why}`);
      console.log(`BRIEFING ${end}: ${week?.briefing?.map((b) => b.text).join(" ") ?? "none"}`);
    }
  }
}
