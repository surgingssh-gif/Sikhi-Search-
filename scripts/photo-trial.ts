/**
 * Tries the photo desk on recent issues without publishing anything: reads
 * the issues from the live site, looks for each story's photograph, and
 * writes what it found (pictures and a report) to a folder for review.
 *
 *   npx tsx scripts/photo-trial.ts out-dir 2026-12-20 2026-12-19 2026-12-18
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { AnthropicJsonLlm, type Edition } from "@ask-sikhi/core";
import { CommonsSearch, photographEdition } from "@ask-sikhi/core/photos";

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
const [out = "photo-trial", ...dates] = process.argv.slice(2);
if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is needed.");
const llm = new AnthropicJsonLlm({});
const commons = new CommonsSearch();
await mkdir(out, { recursive: true });
const report: string[] = [];
let cost = 0;
for (const date of dates) {
  // A trial issue kept in trial-issues/ is used in place of the live one; a live issue keeps any photographs it has.
  const local = await readFile(path.join("trial-issues", `${date}.json`), "utf8").catch(() => null);
  const edition = (local ? JSON.parse(local) : await (await fetch(`${SITE}/${date}.json`)).json()) as Edition;
  for (const a of edition.articles) if (a.photo === null) a.photo = undefined;
  const usages = await photographEdition(edition, { llm, commons, dir: out, log: (m) => (console.log(m), report.push(`${date}  ${m}`)) });
  cost += usages.reduce((s, u) => s + u.costUsd, 0);
  await writeFile(path.join(out, `${date}.json`), JSON.stringify(edition, null, 1));
}
report.push(`\nModel cost: $${cost.toFixed(4)}`);
await writeFile(path.join(out, "report.txt"), report.join("\n"));
console.log(report.at(-1));
