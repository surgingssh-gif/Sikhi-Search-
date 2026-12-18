/**
 * Test-paints the paper's illustrations before changing how they are made.
 * Run by .github/workflows/art-samples.yml, which keeps the pictures as a
 * download on the run's page.
 *
 * Usage: tsx scripts/art-samples.ts <output folder>
 * Paints the six newest illustrated stories on the live site exactly as the
 * daily build would (Claude briefs and checks each, the image model paints),
 * so the result shows what new issues will look like.
 * Needs ANTHROPIC_API_KEY and OPENAI_API_KEY.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { AnthropicJsonLlm, type Edition, type LlmUsage } from "@ask-sikhi/core";
import { illustrate, OpenAiImages } from "@ask-sikhi/core/art";

const out = process.argv[2] ?? "art-samples";
const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error("OPENAI_API_KEY is not set");
if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
await mkdir(out, { recursive: true });

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions/";
const index = (await (await fetch(`${SITE}index.json`)).json()) as { date: string }[];
const stories = [];
for (const { date } of index.slice(0, 3)) {
  const edition = (await (await fetch(`${SITE}${date}.json`)).json()) as Edition;
  stories.push(...edition.articles);
}

const llm = new AnthropicJsonLlm({});
const images = new OpenAiImages(key);
const usages: LlmUsage[] = [];
const taken: string[] = [];
let n = 0;
for (const article of stories.slice(0, 6)) {
  n++;
  try {
    const made = await illustrate(article, images, llm, usages, console.log, taken);
    if (!made) {
      console.log(`${n}. No picture passed the check for "${article.headline}".`);
      continue;
    }
    await writeFile(`${out}/${n}-${article.slug.slice(0, 40)}.webp`, made.picture.data);
    taken.push(made.alt);
    console.log(`${n}. Painted "${article.headline}": ${made.alt}`);
  } catch (err) {
    console.error(`${n}. Couldn't paint "${article.headline}": ${String(err).slice(0, 300)}`);
  }
}
