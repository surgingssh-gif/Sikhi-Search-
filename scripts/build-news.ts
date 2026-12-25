/**
 * The hourly news job. Fetches the feeds, has the model rate and summarise
 * the stories, writes today's edition note and the opening paragraphs of the
 * main stories, and saves it all as JSON files the website reads. Runs on
 * GitHub's computers (see .github/workflows/site.yml), so the news stays
 * fresh with no server of our own.
 *
 * Once a day, from 5 a.m. in New York, it also writes the day's stories (see
 * packages/core/src/magazine/edition.ts). They are saved in the newsroom, and
 * what passed the checks and the AI editor (see scripts/newsroom.ts) goes into
 * the editions folder, which keeps every back issue, and that into the site.
 *
 * Usage: tsx scripts/build-news.ts <output folder> [memory file] [editions folder]
 * Needs ANTHROPIC_API_KEY; without it the stories keep their keyword guesses and nothing is written.
 * Needs NEWSROOM_KEY (Admin > Stories > Make a key) and the public Supabase settings to write or print anything new.
 * FORCE_EDITION=1 writes today's stories again now.
 */
import { adoptArt } from "./adopt-art";
import { adoptArticles } from "./adopt-articles";
import { changeWording } from "./change-wording";
import { decided, draftedIssues, draftsOf, Newsroom, publishApproved, weekDue, type NewsroomState } from "./newsroom";
import { draftTopics } from "./topics";
import { readEditions, updateSearch } from "./week";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { jantriIcs } from "@ask-sikhi/core/calendar";
import path from "node:path";
import {
  AnthropicJsonLlm,
  editionDate,
  editionHour,
  fetchArticle,
  searchNews,
  isGoogleNewsLink,
  isNews,
  NewsService,
  resolveGoogleNewsUrl,
  pickWeek,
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

/*
 * What the model writes is saved in the newsroom first (see scripts/newsroom.ts)
 * and then printed by itself, except a story the AI editor held back. Without
 * the key, or if the newsroom can't be reached, nothing new is written or
 * printed, and the site stays as it was.
 */
const newsroom = Newsroom.fromEnv();
let state: NewsroomState | null = null;
const readNewsroom = async () => {
  const s = await newsroom!.read();
  return { ...s, drafts: decided(s.drafts) };
};
if (!newsroom) console.log("No NEWSROOM_KEY, so no new stories are written: there is nowhere to save them.");
else
  try {
    state = await readNewsroom();
  } catch (err) {
    console.error("The newsroom couldn't be reached, so nothing new is written or printed this time:", String(err));
  }
/** Saving what was just paid for is worth a few tries. */
const saveDrafts = async (...args: Parameters<Newsroom["save"]>) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await newsroom!.save(...args);
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, attempt * 5000));
    }
  }
};

// First anything the last run saved but didn't print, and what an administrator has decided since.
const changed = state ? await publishApproved(editionsDir, state.drafts, (m) => console.log(m)) : [];
/** Prints what was just saved. If the newsroom can't be reached now, the next run does it. */
const publishSaved = async () => {
  try {
    state = await readNewsroom();
    changed.push(...(await publishApproved(editionsDir, state.drafts, (m) => console.log(m))));
  } catch (err) {
    console.error("What was just written will be printed next time:", String(err));
  }
};

if (llm && state && (force || (!state.days.includes(today) && !index.some((e) => e.date === today) && editionHour() >= 5))) {
  console.log(`Writing the stories for ${today}.`);
  // This log is public, so what the desk says about each story is kept in the newsroom instead.
  const lines: string[] = [];
  try {
    const earlier = index.filter((e) => e.date !== today);
    // The last five days, so today's doesn't repeat their stories: what was printed, and what was drafted and may not have been.
    const printed = (await Promise.all(earlier.slice(0, 5).map((e) => readJson<Edition>(path.join(editionsDir, `${e.date}.json`))))).filter((e): e is Edition => !!e);
    const drafted = draftedIssues(state.drafts).filter((e) => e.date !== today).slice(0, 5);
    const edition: Edition = await writeEdition({
      llm,
      items,
      date: today,
      issue: 0,
      recent: [...drafted, ...printed.filter((e) => !drafted.some((d) => d.date === e.date))].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
      // The full article, for the writer to read: the publisher's page, not Google's link.
      search: searchNews,
      fetchText: async (item) => {
        const url = isGoogleNewsLink(item.url) ? await resolveGoogleNewsUrl(item.url) : item.url;
        return url ? fetchArticle(url) : [];
      },
      log: (m) => lines.push(m),
    });
    const saved = await saveDrafts(today, draftsOf(edition), { cost: edition.costUsd, log: lines.join("\n"), again: force });
    console.log(`${saved} pieces saved: ${edition.articles.length} stories, of which the editor held back ${Object.keys(edition.held ?? {}).length}, and ${edition.briefs.length} briefs, for $${edition.costUsd}.`);
    await publishSaved();
  } catch (err) {
    // The next run tries again. Only the kind of error: its text could quote a draft.
    console.error(`The day's drafts couldn't be written or saved (${err instanceof Error ? err.name : "error"}${/newsroom answered/.test(String(err)) ? `: ${String(err)}` : ""}).`);
  }
}

// Articles written again and approved replace the short versions first printed.
try {
  const adopted = await adoptArticles(path.join(import.meta.dirname, "approved-articles.json"), editionsDir);
  if (adopted) console.log(`${adopted} approved rewrites added.`);
} catch (err) {
  console.error("The approved rewrites couldn't be added:", err);
}

// Then the approved wording changes, which have to follow the rewrites.
try {
  const made = await changeWording(path.join(import.meta.dirname, "wording-changes.json"), editionsDir);
  if (made) console.log(`${made} approved wording changes made.`);
} catch (err) {
  console.error("The approved wording changes couldn't be made:", err);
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
// A story printed after a newer issue is out still gets its map and artwork.
for (const date of changed.filter((d) => d !== latest?.date)) {
  const file = path.join(editionsDir, `${date}.json`);
  const issue = await readJson<Edition>(file);
  if (!llm || !issue) continue;
  const { illustrateEdition, OpenAiImages } = await import("@ask-sikhi/core/art");
  try {
    const style = { data: await readFile(path.join(import.meta.dirname, "house-style.webp")), mediaType: "image/webp" as const };
    await illustrateEdition(issue, { llm, images: process.env.OPENAI_API_KEY ? new OpenAiImages(process.env.OPENAI_API_KEY) : undefined, style, dir: editionsDir, log: (m) => console.log(`${date}: ${m}`) });
    await writeFile(file, JSON.stringify(issue));
  } catch (err) {
    console.error(`${date}: the art couldn't be made:`, err);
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

// The This Week page's stories and briefing, and the ongoing stories: chosen and checked once per issue, saved, then printed.
if (llm && state && newsroom) {
  const editions = await readEditions(editionsDir);
  const newest = editions.map((e) => e.date).sort().at(-1);
  if (newest && weekDue(state, newest))
    try {
      const picked = await pickWeek(editions, llm);
      if (picked) await saveDrafts(newest, [{ kind: "week", slug: "week", payload: picked.week, flags: picked.flags }]);
      if (picked) console.log(`The week to ${picked.week.to} was chosen, for $${picked.costUsd.toFixed(4)}.`);
    } catch (err) {
      console.error(`The week's stories couldn't be chosen or saved (${err instanceof Error ? err.name : "error"}).`);
    }
  try {
    const drafts = await draftTopics(editionsDir, llm, state.drafts, () => {});
    if (drafts.length) console.log(`${await saveDrafts(today, drafts)} updates to the ongoing stories saved.`);
  } catch (err) {
    console.error(`The ongoing stories couldn't be checked or saved (${err instanceof Error ? err.name : "error"}).`);
  }
}
if (llm && state) await publishSaved();
try {
  console.log(`${await updateSearch(editionsDir)} articles can be searched.`);
} catch (err) {
  console.error("The search file couldn't be written:", err);
}
await cp(editionsDir, path.join(outDir, "editions"), { recursive: true });
