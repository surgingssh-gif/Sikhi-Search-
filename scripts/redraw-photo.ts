/**
 * Redraws a published story's own licensed photograph of a place as artwork,
 * in a few of the paper's media, so one can be approved by hand. Publishes
 * nothing. The photograph's author and licence must be credited with the
 * artwork, since it is made from their picture.
 *
 *   npx tsx scripts/redraw-photo.ts out-dir 2026-12-21 the-story-slug
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Edition } from "@ask-sikhi/core";
import { MEDIA, PALETTE, type Medium, type PaletteColour } from "@ask-sikhi/core/art";

const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
const [out = "art-trial", date, slug] = process.argv.slice(2);
if (!date || !slug) throw new Error("Give the issue's date and the story's slug.");
const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error("OPENAI_API_KEY is needed.");
const edition = (await (await fetch(`${SITE}/${date}.json`)).json()) as Edition;
const photo = edition.articles.find((a) => a.slug === slug)?.photo;
if (!photo) throw new Error(`No photograph for ${slug} in ${date}.`);
const source = await fetch(`${SITE}/${photo.file}`);
if (!source.ok) throw new Error(`Photograph: HTTP ${source.status}`);
const bytes = new Uint8Array(await source.arrayBuffer());

const VERSIONS: { medium: Medium; colours: PaletteColour[] }[] = [
  { medium: "gouache", colours: ["sandstone", "ochre", "olive"] },
  { medium: "linocut", colours: ["ochre", "maroon", "sandstone"] },
  { medium: "risograph", colours: ["terracotta", "ochre", "olive"] },
];

async function redraw({ medium, colours }: (typeof VERSIONS)[number]) {
  const prompt = `Redraw the building in this photograph as editorial artwork. ${MEDIA[medium].prompt}
Colours: ${colours.map((c) => `${c} (${PALETTE[c]})`).join(", ")}, with natural tones; the domes stay gold and the walls pale. No other strong colours.
Keep the building true to the photograph: the same domes, kiosks, storeys, arches and proportions, drawn carefully and with respect. Invent no new architecture.
Composition: a wide view with the building centred, calm open sky above and on both sides, and the main dome and its finial whole, near the middle of the picture's height, so the picture can be cropped to a wide, shallow strip.
Leave out the overhead wires, poles, awnings, vehicles and clutter.
No people, text, letters, numbers, signs, logos, flags or watermarks. It must read as a drawing or print, never as a photograph, and with no glossy 3D look.`;
  const form = new FormData();
  form.set("model", process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2.5-flare");
  form.set("prompt", prompt);
  form.set("size", "1536x1024");
  form.set("quality", "medium");
  form.set("output_format", "webp");
  form.set("output_compression", "82");
  form.append("image[]", new Blob([bytes], { type: "image/jpeg" }), "photo.jpg");
  const res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: form });
  if (!res.ok) throw new Error(`Image model: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  const b64 = ((await res.json()) as { data?: { b64_json?: string }[] }).data?.[0]?.b64_json;
  if (!b64) throw new Error("Image model: no picture in the reply");
  await writeFile(path.join(out, `redraw-${medium}.webp`), Buffer.from(b64, "base64"));
  console.log(`Redrew the photograph as ${medium}.`);
}

await mkdir(out, { recursive: true });
const results = await Promise.allSettled(VERSIONS.map(redraw));
for (const r of results) if (r.status === "rejected") console.log(String(r.reason));
if (results.every((r) => r.status === "rejected")) process.exit(1);
