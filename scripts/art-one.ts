/**
 * Paints a few versions of the artwork for one published story, each in a
 * different medium, without publishing anything, so one can be approved by hand.
 *
 *   npx tsx scripts/art-one.ts out-dir 2026-12-21 the-story-slug [versions]
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AnthropicJsonLlm, type Edition, type LlmUsage } from "@ask-sikhi/core";
import { artLabel, illustrate, OpenAiImages, type IssueArt } from "@ask-sikhi/core/art";

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
const [out = "art-trial", date, slug, versions = "3"] = process.argv.slice(2);
if (!date || !slug) throw new Error("Give the issue's date and the story's slug.");
if (!process.env.ANTHROPIC_API_KEY || !process.env.OPENAI_API_KEY) throw new Error("ANTHROPIC_API_KEY and OPENAI_API_KEY are needed.");
const llm = new AnthropicJsonLlm({});
const images = new OpenAiImages(process.env.OPENAI_API_KEY);
await mkdir(out, { recursive: true });
const edition = (await (await fetch(`${SITE}/${date}.json`)).json()) as Edition;
const article = edition.articles.find((a) => a.slug === slug);
if (!article) throw new Error(`No story ${slug} in ${date}.`);
const usages: LlmUsage[] = [];
const issue: IssueArt = { media: [], leads: [], cultural: 0, shows: [] };
const made: unknown[] = [];
for (let n = 1; n <= Number(versions); n++) {
  const piece = await illustrate(article, images, llm, usages, console.log, issue);
  if (!piece) continue;
  const { picture, ...art } = piece;
  await writeFile(path.join(out, `version-${n}.webp`), picture.data);
  made.push({ version: n, ...art, label: artLabel(art.medium) });
  // Each version differs from the ones before it.
  issue.media.push(art.medium);
  if (art.colours[0]) issue.leads.push(art.colours[0]);
  issue.shows.push(art.alt);
}
await writeFile(path.join(out, "versions.json"), JSON.stringify(made, null, 1));
console.log(`${made.length} versions kept. Claude cost: $${usages.reduce((s, u) => s + u.costUsd, 0).toFixed(4)}.`);
