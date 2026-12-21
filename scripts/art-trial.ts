/**
 * Tries the art desk on recent issues without publishing anything: reads the
 * issues from the live site, looks for photographs (and archival ones) where
 * none was found, then has the art desk make labelled artwork for the stories
 * still without a picture. Writes the issues, pictures and a report to a
 * folder for review.
 *
 *   npx tsx scripts/art-trial.ts out-dir 2026-12-20 2026-12-19 2026-12-18
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AnthropicJsonLlm, type Edition, type EditionPhoto } from "@ask-sikhi/core";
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
  // Keep the photographs the live issue already has; search again for the rest, so archival photographs get a chance.
  const kept = new Map<string, EditionPhoto>();
  for (const a of edition.articles) {
    if (a.photo) kept.set(a.slug, a.photo);
    a.photo = kept.has(a.slug) ? a.photo : undefined;
    a.art = undefined;
  }
  const usages = await photographEdition(edition, { llm, commons: new CommonsSearch(), dir: out, log: (m) => say(`  ${m}`) });
  usages.push(...(await illustrateEdition(edition, { llm, images, dir: out, log: (m) => say(`  ${m}`) })));
  cost += usages.reduce((s, u) => s + u.costUsd, 0);
  for (const a of edition.articles) {
    if (a.art) pieces++;
    const kind = a.photo ? (a.photo.archival ? "ARCHIVAL" : "PHOTO   ") : a.art ? "ART     " : "TEXT    ";
    say(`  ${kind} ${a.headline}${a.art?.label ? `  [${a.art.label} ${a.art.colours?.join(", ")}]` : ""}`);
  }
  await writeFile(path.join(out, `${date}.json`), JSON.stringify(edition, null, 1));
}
say(`\nClaude cost: $${cost.toFixed(4)}. Artwork kept: ${pieces} (each about $0.05 to make, more with retries).`);
await writeFile(path.join(out, "report.txt"), report.join("\n"));
