/**
 * Redraws a published story's own licensed photograph of a place as artwork,
 * in a few of the paper's media, so one can be approved by hand. Publishes
 * nothing. The photograph's author and licence must be credited with the
 * artwork, since it is made from their picture.
 *
 *   npx tsx scripts/redraw-photo.ts out-dir 2026-12-21 the-story-slug
 *
 * With STYLE_FROM="2026-12-23/another-slug-art.webp" (one of the paper's own
 * pieces), it matches that piece's look instead, in three compositions.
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

const styleFrom = process.env.STYLE_FROM?.trim();
let style: Uint8Array<ArrayBuffer> | null = null;
if (styleFrom) {
  const res = await fetch(`${SITE}/${styleFrom}`);
  if (!res.ok) throw new Error(`Style picture: HTTP ${res.status}`);
  style = new Uint8Array(await res.arrayBuffer());
}

/** Compositions for a piece that matches another's look. */
const MATCHED = [
  "Behind the building, a sky of plain deep indigo paper with one long torn sandstone paper edge low across it.",
  "Behind the building, a sky of plain warm sandstone paper, with a band of deep indigo paper torn along the top of the picture, clear of the dome.",
  "Behind the building, a sky of plain warm sandstone paper with a large torn piece of deep indigo paper directly behind the dome, so the dome stands out against it.",
];

const VERSIONS: { medium: Medium; colours: PaletteColour[] }[] = [
  { medium: "gouache", colours: ["sandstone", "ochre", "olive"] },
  { medium: "linocut", colours: ["ochre", "maroon", "sandstone"] },
  { medium: "risograph", colours: ["terracotta", "ochre", "olive"] },
];

async function edit(prompt: string, name: string) {
  const form = new FormData();
  form.set("model", process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2.5-flare");
  form.set("prompt", prompt);
  form.set("size", "1536x1024");
  form.set("quality", "medium");
  form.set("output_format", "webp");
  form.set("output_compression", "82");
  form.append("image[]", new Blob([bytes], { type: "image/jpeg" }), "photo.jpg");
  if (style) form.append("image[]", new Blob([style], { type: "image/webp" }), "style.webp");
  const res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: form });
  if (!res.ok) throw new Error(`Image model: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  const b64 = ((await res.json()) as { data?: { b64_json?: string }[] }).data?.[0]?.b64_json;
  if (!b64) throw new Error("Image model: no picture in the reply");
  await writeFile(path.join(out, `redraw-${name}.webp`), Buffer.from(b64, "base64"));
  console.log(`Redrew the photograph as ${name}.`);
}

const matchStyle = (composition: string, i: number) =>
  edit(
    `The first picture is a photograph of a building. The second is a finished piece of editorial artwork, given only for its style. Make a new piece showing the building from the first picture in exactly the style of the second, as if the same artist made both.
Match the second picture's look: a finely detailed, realistic black-and-white photographic cut-out with soft natural light and gentle shadows, set against flat sheets of torn, textured paper in deep indigo and warm sandstone; clean, calm and precise, muted colours, a little fine grain. Take nothing else from it: no courtroom, furniture, windows or maps.
The building: true to the photograph, with the same domes, kiosks, storeys, arches and proportions, complete and undamaged, treated with respect. Its walls are soft greys and warm off-white; its domes keep a quiet, muted gold. Paper is torn only in the sky and never across the building. Invent no new architecture.
${composition}
Composition: a wide view with the building centred and calm space on both sides, the main dome and its finial whole, near the middle of the picture's height, so the picture can be cropped to a wide, shallow strip. The artwork fills the whole picture, with no border or frame.
Leave out the overhead wires, poles, awnings, vehicles and clutter. No people, text, letters, numbers, signs, logos, flags or watermarks. No bold black outlines, no cartoon look, no glossy 3D look.`,
    `match-${i + 1}`,
  );

async function redraw({ medium, colours }: (typeof VERSIONS)[number]) {
  const prompt = `Redraw the building in this photograph as editorial artwork. ${MEDIA[medium].prompt}
Colours: ${colours.map((c) => `${c} (${PALETTE[c]})`).join(", ")}, with natural tones; the domes stay gold and the walls pale. No other strong colours.
Keep the building true to the photograph: the same domes, kiosks, storeys, arches and proportions, drawn carefully and with respect. Invent no new architecture.
Composition: a wide view with the building centred, calm open sky above and on both sides, and the main dome and its finial whole, near the middle of the picture's height, so the picture can be cropped to a wide, shallow strip.
Leave out the overhead wires, poles, awnings, vehicles and clutter.
No people, text, letters, numbers, signs, logos, flags or watermarks. It must read as a drawing or print, never as a photograph, and with no glossy 3D look.`;
  await edit(prompt, medium);
}

await mkdir(out, { recursive: true });
const results = await Promise.allSettled(style ? MATCHED.map(matchStyle) : VERSIONS.map(redraw));
for (const r of results) if (r.status === "rejected") console.log(String(r.reason));
if (results.every((r) => r.status === "rejected")) process.exit(1);
