/**
 * Tries the editorial desk on past days without publishing anything: fetches
 * and rates today's news with the current feeds and rules, then writes the
 * issue each given day would have had (from the stories published by then),
 * next to the issue that actually ran, with a report for review.
 *
 *   npx tsx scripts/edition-trial.ts out-dir 2026-12-18 2026-12-19 2026-12-20
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  AnthropicJsonLlm,
  credibilityOf,
  editionCandidates,
  editorialScore,
  fetchArticleParagraphs,
  isGoogleNewsLink,
  NewsService,
  relevanceOf,
  resolveGoogleNewsUrl,
  writeEdition,
  type Edition,
  type EditionSummary,
} from "@ask-sikhi/core";

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
const [out = "edition-trial", ...dates] = process.argv.slice(2);
if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is needed.");
const llm = new AnthropicJsonLlm({});
await mkdir(out, { recursive: true });
const report: string[] = [];
const say = (m: string) => {
  console.log(m);
  report.push(m);
};

const news = new NewsService({ llm });
await news.latest();
await news.settled();
const { items, failed } = await news.latest();
const byFeed = new Map<string, number>();
for (const i of items) byFeed.set(i.feedId, (byFeed.get(i.feedId) ?? 0) + 1);
say(`${items.length} stories; feeds that failed: ${failed.join(", ") || "none"}.`);
say(`By feed: ${[...byFeed].map(([f, n]) => `${f} ${n}`).join(", ")}`);
const rel = [0, 1, 2, 3].map((r) => items.filter((i) => i.language === "en" && relevanceOf(i) === r).length);
say(`Relevance of the English stories: 0: ${rel[0]}, 1: ${rel[1]}, 2: ${rel[2]}, 3: ${rel[3]}.`);
await writeFile(path.join(out, "news.json"), JSON.stringify({ items }, null, 1));

const index = (await (await fetch(`${SITE}/index.json`)).json()) as EditionSummary[];
const load = async (date: string) => (await (await fetch(`${SITE}/${date}.json`)).json()) as Edition;
let total = 0;
for (const date of dates) {
  // As if written at 5 a.m. in New York that day.
  const at = Date.parse(`${date}T10:00:00Z`);
  const known = items.filter((i) => !i.publishedAt || Date.parse(i.publishedAt) <= at);
  const recent = await Promise.all(index.filter((e) => e.date < date).slice(0, 5).map((e) => load(e.date)));
  const ran = index.find((e) => e.date === date);
  say(`\n=== ${date} ===`);
  say(`Ran: ${ran?.headline ?? "(none)"}`);
  say("Top candidates by editorial score:");
  for (const c of editionCandidates(known, at).slice(0, 12))
    say(`  ${editorialScore(c, at).toFixed(1)}  rel ${relevanceOf(c)} appeal ${c.appeal} cred ${credibilityOf(c)}  ${c.source}: ${c.title}`);
  try {
    const edition = await writeEdition({
      llm,
      items: known,
      date,
      issue: ran?.issue ?? 0,
      recent,
      now: () => at,
      fetchText: async (item) => {
        const url = isGoogleNewsLink(item.url) ? await resolveGoogleNewsUrl(item.url) : item.url;
        return url ? fetchArticleParagraphs(url, globalThis.fetch.bind(globalThis), 40) : [];
      },
      log: (m) => say(`  · ${m}`),
    });
    total += edition.costUsd;
    await writeFile(path.join(out, `${date}.json`), JSON.stringify(edition, null, 1));
    say(`Cover: [${edition.articles[0]?.kicker}] ${edition.articles[0]?.headline}`);
    for (const a of edition.articles.slice(1)) say(`  Feature: [${a.kicker}] ${a.headline}  (${a.headline.split(/\s+/).length} words)`);
    say(`  ${edition.briefs.length} briefs:`);
    for (const b of edition.briefs) say(`    [${b.kicker}] ${b.headline}  (${b.source.outlet})`);
    say(`  Cost $${edition.costUsd}`);
  } catch (err) {
    say(`  Couldn't write it: ${String(err)}`);
  }
}
say(`\nTotal for the issues: $${total.toFixed(4)}`);
await writeFile(path.join(out, "report.txt"), report.join("\n"));
