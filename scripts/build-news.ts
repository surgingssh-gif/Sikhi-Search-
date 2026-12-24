/**
 * The hourly news job. Fetches the feeds, has the model rate and summarise
 * the stories, writes today's edition note and the opening paragraphs of the
 * main stories, and saves it all as JSON files the website reads. Runs on
 * GitHub's computers (see .github/workflows/site.yml), so the news stays
 * fresh with no server of our own.
 *
 * Once a day, from 5 a.m. in New York, it also writes the day's issue of the
 * magazine (see packages/core/src/magazine/edition.ts) into the editions
 * folder, which keeps every back issue, and copies the folder into the site.
 *
 * Usage: tsx scripts/build-news.ts <output folder> [memory file] [editions folder]
 * Needs ANTHROPIC_API_KEY; without it the stories keep their keyword guesses and no issue is written.
 * FORCE_EDITION=1 writes today's issue now, replacing one already written.
 */
import { adoptArt } from "./adopt-art";
import { adoptArticles } from "./adopt-articles";
import { updateTopicFile } from "./topics";
import { updateSearch, updateWeek } from "./week";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { jantriIcs } from "@ask-sikhi/core/calendar";
import path from "node:path";
import {
  AnthropicJsonLlm,
  editionDate,
  editionHour,
  fetchFullArticle,
  searchNews,
  isGoogleNewsLink,
  isNews,
  NewsService,
  resolveGoogleNewsUrl,
  writeEdition,
  type Edition,
  type EditionSummary,
  type NewsMemory,
} from "@ask-sikhi/core";

const [outDir, memoryFile = ".news-memory.json", editionsDir = ".editions"] = process.argv.slice(2);
if (!outDir) {
  console.error("Usage: tsx scripts/build-news.ts <output folder> [memory file]");
  process.exit(1);
}

/** How many stories get their opening paragraphs fetched for the preview. */
const PREVIEWS = 120;

async function readMemory(): Promise<NewsMemory | undefined> {
  try {
    return JSON.parse(await readFile(memoryFile, "utf8")) as NewsMemory;
  } catch {
    return undefined;
  }
}

const memory = await readMemory();
const llm = process.env.ANTHROPIC_API_KEY ? new AnthropicJsonLlm({}) : undefined;
const news = new NewsService({ ...(llm ? { llm } : {}), ...(memory ? { memory } : {}) });

console.log(memory ? `Reusing ${memory.ratings.length} ratings and ${memory.summaries.length} summaries from the last run.` : "No memory from a last run; starting fresh.");
console.log(llm ? "Rating and summarising with the model." : "No ANTHROPIC_API_KEY: keyword guesses only.");

// Fetch, then wait for the rating, link resolving and summaries to finish.
await news.latest();
await news.settled();
const { items, failed, fetchedAt } = await news.latest();
console.log(`${items.length} stories (${items.filter((i) => i.rated === "model").length} rated by the model, ${items.filter((i) => i.summary).length} summarised); feeds that failed: ${failed.join(", ") || "none"}.`);

await mkdir(path.join(outDir, "articles"), { recursive: true });
const write = (name: string, value: unknown) => writeFile(path.join(outDir, name), JSON.stringify(value));

await write("news.json", { items, failed, fetchedAt });

if (llm) {
  try {
    const briefing = await news.briefingToday();
    await write("briefing.json", { generatedAt: briefing.generatedAt, lede: briefing.lede, bullets: briefing.bullets });
  } catch (err) {
    console.error("The edition note couldn't be written:", err);
  }
}

// Opening paragraphs for the most important stories, a few pages at a time. Remembered stories aren't fetched again.
const good = items
  .filter(isNews)
  .sort((a, b) => b.appeal - a.appeal || b.interest - a.interest)
  .slice(0, PREVIEWS);
let next = 0;
let found = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (next < good.length) {
      const item = good[next++]!;
      const article = await news.article(item.id);
      if (!article) continue;
      if (article.paragraphs.length) found++;
      await write(`articles/${item.id}.json`, article);
    }
  }),
);
console.log(`Opening paragraphs for ${found} of ${good.length} stories.`);

await writeFile(memoryFile, JSON.stringify(news.memory()));
// The Sikh calendar as a feed calendar apps can subscribe to (webcal://…/data/sikh-calendar.ics); it grows when a new Jantri is added.
await writeFile(path.join(outDir, "sikh-calendar.ics"), jantriIcs());
console.log(`Saved the news to ${outDir}.`);

// The magazine: today's issue, once, from 5 a.m. in New York.
async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

await mkdir(editionsDir, { recursive: true });
const today = editionDate();
const index = (await readJson<EditionSummary[]>(path.join(editionsDir, "index.json"))) ?? [];
const force = process.env.FORCE_EDITION === "1";
const due = force || (!index.some((e) => e.date === today) && editionHour() >= 5);
if (llm && due) {
  console.log(`Writing the issue for ${today}.`);
  try {
    const earlier = index.filter((e) => e.date !== today);
    // The last five issues, so today's doesn't repeat their stories.
    const recent = (await Promise.all(earlier.slice(0, 5).map((e) => readJson<Edition>(path.join(editionsDir, `${e.date}.json`))))).filter((e): e is Edition => !!e);
    const edition: Edition = await writeEdition({
      llm,
      items,
      date: today,
      issue: (earlier[0]?.issue ?? 0) + 1,
      recent,
      // The full article, for the writer to read: the publisher's page, not Google's link.
      search: searchNews,
      fetchText: async (item) => {
        const url = isGoogleNewsLink(item.url) ? await resolveGoogleNewsUrl(item.url) : item.url;
        return url ? fetchFullArticle(url) : [];
      },
      log: (m) => console.log(m),
    });
    await writeFile(path.join(editionsDir, `${today}.json`), JSON.stringify(edition));
    await writeFile(path.join(editionsDir, "latest.json"), JSON.stringify(edition));
    const entry: EditionSummary = { date: today, issue: edition.issue, headline: edition.articles[0]!.headline };
    await writeFile(path.join(editionsDir, "index.json"), JSON.stringify([entry, ...earlier]));
    console.log(`Issue ${edition.issue}: ${edition.articles.length} articles and ${edition.briefs.length} briefs, for $${edition.costUsd}. Cover: ${entry.headline}`);
  } catch (err) {
    // Yesterday's issue stays up; the next run tries again.
    console.error("The issue couldn't be written:", err);
  }
}

// Articles written again and approved replace the short versions first printed.
try {
  const adopted = await adoptArticles(path.join(import.meta.dirname, "approved-articles.json"), editionsDir);
  if (adopted) console.log(`${adopted} approved rewrites added.`);
} catch (err) {
  console.error("The approved rewrites couldn't be added:", err);
}

// Artwork approved in a trial goes in as it is.
try {
  const adopted = await adoptArt(path.join(import.meta.dirname, "approved-art"), editionsDir);
  if (adopted) console.log(`${adopted} approved pieces of artwork added.`);
} catch (err) {
  console.error("The approved artwork couldn't be added:", err);
}

// The latest issue's maps and illustrations: anything not yet tried, so a failed picture is retried next hour.
const latest = await readJson<Edition>(path.join(editionsDir, "latest.json"));
// REPAINT=slug,slug (or "all") paints those stories' illustrations again (from the Actions tab's "Run workflow").
const repaint = (process.env.REPAINT ?? "").split(",").map((s) => s.trim()).filter(Boolean);
for (const a of latest?.articles ?? []) if (repaint.some((r) => r === "all" || a.slug.startsWith(r))) {
  delete a.art;
  delete a.artTried;
}
// REPHOTO=slug,slug (or "all") looks for those stories' photographs again.
const rephoto = (process.env.REPHOTO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
for (const a of latest?.articles ?? []) if (rephoto.some((r) => r === "all" || a.slug.startsWith(r))) delete a.photo;
// Photographs first: the art desk then fills the gaps, and takes over the most generic ones so photographs and artwork mix.
if (llm && latest?.articles.some((a) => a.photo === undefined)) {
  const { photographEdition, CommonsSearch } = await import("@ask-sikhi/core/photos");
  console.log("Looking for the issue's photographs on Wikimedia Commons.");
  try {
    const usages = await photographEdition(latest, { llm, commons: new CommonsSearch(), dir: editionsDir, log: (m) => console.log(m) });
    await writeFile(path.join(editionsDir, "latest.json"), JSON.stringify(latest));
    await writeFile(path.join(editionsDir, `${latest.date}.json`), JSON.stringify(latest));
    console.log(`${latest.articles.filter((a) => a.photo).length} photographs; choosing and checking them cost $${usages.reduce((s, u) => s + u.costUsd, 0).toFixed(4)}.`);
  } catch (err) {
    console.error("The issue's photographs couldn't be found:", err);
  }
}
// The front page draws on the last week's issues, so those get photographs too: issues from before the photo desk,
// two a run so a run stays short, until every one of the last seven has been looked at.
if (llm) {
  const { photographEdition, CommonsSearch } = await import("@ask-sikhi/core/photos");
  const dates = ((await readJson<EditionSummary[]>(path.join(editionsDir, "index.json"))) ?? []).map((e) => e.date).filter((d) => d !== latest?.date).slice(0, 7);
  let done = 0;
  for (const date of dates) {
    if (done >= 2) break;
    const file = path.join(editionsDir, `${date}.json`);
    const issue = await readJson<Edition>(file);
    if (!issue?.articles.some((a) => a.photo === undefined)) continue;
    done++;
    try {
      const usages = await photographEdition(issue, { llm, commons: new CommonsSearch(), dir: editionsDir, log: (m) => console.log(`${date}: ${m}`) });
      await writeFile(file, JSON.stringify(issue));
      console.log(`${date}: ${issue.articles.filter((a) => a.photo).length} photographs, for $${usages.reduce((s, u) => s + u.costUsd, 0).toFixed(4)}.`);
    } catch (err) {
      console.error(`${date}: the photographs couldn't be found:`, err);
    }
  }
}
// REDRAW_MAPS=1 draws the issue's maps again, after a change to how they're made.
if (process.env.REDRAW_MAPS === "1") for (const a of latest?.articles ?? []) delete a.map;
if (llm && latest?.articles.some((a) => a.map === undefined || (!a.artTried && !a.art?.medium && process.env.OPENAI_API_KEY))) {
  const { illustrateEdition, OpenAiImages } = await import("@ask-sikhi/core/art");
  const images = process.env.OPENAI_API_KEY ? new OpenAiImages(process.env.OPENAI_API_KEY) : undefined;
  console.log(images ? "Drawing the issue's maps and illustrations." : "Drawing the issue's maps (no OPENAI_API_KEY, so no illustrations).");
  try {
    // The piece whose look the paper's collages match.
    const style = { data: await readFile(path.join(import.meta.dirname, "house-style.webp")), mediaType: "image/webp" as const };
    const usages = await illustrateEdition(latest, { llm, images, style, dir: editionsDir, log: (m) => console.log(m) });
    await writeFile(path.join(editionsDir, "latest.json"), JSON.stringify(latest));
    await writeFile(path.join(editionsDir, `${latest.date}.json`), JSON.stringify(latest));
    const pictures = latest.articles.filter((a) => a.art?.medium).length;
    const maps = latest.articles.filter((a) => a.map).length;
    console.log(`${pictures} illustrations and ${maps} maps; the art direction and checks cost $${usages.reduce((s, u) => s + u.costUsd, 0).toFixed(4)}.`);
  } catch (err) {
    console.error("The issue's art couldn't be made:", err);
  }
}

// The This Week page: the week's most important stories, chosen once per issue, and the search of every article.
try {
  if (llm) await updateWeek(editionsDir, llm, (m) => console.log(m));
} catch (err) {
  console.error("The week's stories couldn't be chosen:", err);
}
// The ongoing stories readers follow: checked for news once per issue.
try {
  if (llm) await updateTopicFile(editionsDir, llm, (m) => console.log(m));
} catch (err) {
  console.error("The ongoing stories couldn't be checked:", err);
}
try {
  console.log(`${await updateSearch(editionsDir)} articles can be searched.`);
} catch (err) {
  console.error("The search file couldn't be written:", err);
}
await cp(editionsDir, path.join(outDir, "editions"), { recursive: true });
