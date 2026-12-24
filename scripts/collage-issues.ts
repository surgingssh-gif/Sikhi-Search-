/**
 * Runs the daily collage step on published issues without publishing anything:
 * the art desk chooses which of their photographs to remake, makes and checks
 * them. A story named by its slug that has artwork in another style instead of
 * a photograph gets a new piece in the house style. Writes the pictures and approved.json, ready for scripts/approved-art.
 *
 *   npx tsx scripts/collage-issues.ts out-dir 2026-12-23 2026-12-22
 *   npx tsx scripts/collage-issues.ts out-dir 2026-12-23/start-of-a-slug
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { AnthropicJsonLlm, type Edition } from "@ask-sikhi/core";
import { illustrateEdition, OpenAiImages, type ImageMaker, type Picture } from "@ask-sikhi/core/art";

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
const [out = "art-trial", ...dates] = process.argv.slice(2);
if (!dates.length) throw new Error("Give the issues' dates.");
if (!process.env.ANTHROPIC_API_KEY || !process.env.OPENAI_API_KEY) throw new Error("ANTHROPIC_API_KEY and OPENAI_API_KEY are needed.");
const llm = new AnthropicJsonLlm({});
const maker = new OpenAiImages(process.env.OPENAI_API_KEY);
// Every picture made is kept, so what the check turns down can be judged too.
let count = 0;
await mkdir(path.join(out, "all"), { recursive: true });
const keep = async (p: Picture) => {
  await writeFile(path.join(out, "all", `${++count}.webp`), p.data);
  return p;
};
const images: ImageMaker = { paint: async (prompt) => keep(await maker.paint(prompt)), redraw: async (prompt, from) => keep(await maker.redraw(prompt, from)) };
const style = { data: await readFile(path.join(import.meta.dirname, "house-style.webp")), mediaType: "image/webp" as const };

const approved = await Promise.all(
  dates.map(async (given) => {
    const [date = "", only = ""] = given.split("/");
    const issue = (await (await fetch(`${SITE}/${date}.json`)).json()) as Edition;
    await mkdir(path.join(out, date), { recursive: true });
    const open = issue.articles.filter((a) => a.slug.startsWith(only) && (a.photo ? !a.art?.medium : only && a.art?.medium !== "collage"));
    const replaced = new Set(open.filter((a) => !a.photo).map((a) => a.slug));
    // Only the photographs are tried again here; stories without one are left as they are.
    for (const a of issue.articles) a.artTried = true;
    for (const a of open) {
      delete a.artTried;
      if (!a.photo) {
        delete a.art;
        a.photo = null;
        continue;
      }
      const res = await fetch(`${SITE}/${a.photo!.file}`);
      if (!res.ok) throw new Error(`${a.photo!.file}: HTTP ${res.status}`);
      await writeFile(path.join(out, a.photo!.file), Buffer.from(await res.arrayBuffer()));
    }
    const usages = await illustrateEdition(issue, { llm, images, style, dir: out, log: (m) => console.log(`${date}: ${m}`) });
    console.log(`${date}: choosing and checking cost $${usages.reduce((s, u) => s + u.costUsd, 0).toFixed(3)}, besides the pictures.`);
    return open
      .filter((a) => a.art?.medium)
      .map((a) => ({ date, slug: a.slug, prefersArt: !!a.photo, art: replaced.has(a.slug) ? { ...a.art!, file: a.art!.file.replace(/-art\.webp$/, "-collage.webp") } : a.art }));
  }),
);
await writeFile(path.join(out, "approved.json"), JSON.stringify(approved.flat(), null, 1));
