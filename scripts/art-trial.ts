/**
 * Tries the art desk on recent issues without publishing anything: reads the
 * issues from the live site with their photographs, then has the art desk make
 * labelled artwork as the daily build would. Writes the issues, pictures and a report to a
 * folder for review.
 *
 *   npx tsx scripts/art-trial.ts out-dir 2026-12-20 2026-12-19 2026-12-18
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AnthropicJsonLlm, showsArt, type Edition } from "@ask-sikhi/core";
import { illustrateEdition, OpenAiImages } from "@ask-sikhi/core/art";
import { CommonsSearch, photographEdition } from "@ask-sikhi/core/photos";

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
const [out = "art-trial", ...dates] = process.argv.slice(2);
if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is needed.");
if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is needed.");
const llm = new AnthropicJsonLlm({});
const images = new OpenAiImages(process.env.OPENAI_API_KEY);
await mkdir(out, { recursive: true });
const report: string[] = [];
const say = (m: string) => {
  console.log(m);
  report.push(m);
};
let cost = 0;
let pieces = 0;
for (const date of dates) {
  const edition = (await (await fetch(`${SITE}/${date}.json`)).json()) as Edition;
  say(`\n=== ${date} ===`);
  // The live issue's own photographs are kept; only stories never looked at are searched.
  for (const a of edition.articles) if (!a.art?.medium) delete a.artTried;
  const usages = await photographEdition(edition, { llm, commons: new CommonsSearch(), dir: out, log: (m) => say(`  ${m}`) });
  usages.push(...(await illustrateEdition(edition, { llm, images, dir: out, log: (m) => say(`  ${m}`) })));
  cost += usages.reduce((s, u) => s + u.costUsd, 0);
  for (const a of edition.articles) {
    if (a.art?.medium) pieces++;
    const kind = showsArt(a) ? "ART     " : a.photo ? (a.photo.archival ? "ARCHIVAL" : "PHOTO   ") : "TEXT    ";
    say(`  ${kind} ${a.headline}${showsArt(a) && a.art ? `  [${a.art.label} ${a.art.colours?.join(", ")}]` : ""}`);
  }
  await writeFile(path.join(out, `${date}.json`), JSON.stringify(edition, null, 1));
}
say(`\nClaude cost: $${cost.toFixed(4)}. Artwork kept: ${pieces} (each about $0.05 to make, more with retries).`);
await writeFile(path.join(out, "report.txt"), report.join("\n"));
