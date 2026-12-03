/**
 * Paints the watercolour flowers on the Gurbani page's Nitnem cards: one
 * flower for each bani, on a transparent background. Run by hand from
 * .github/workflows/paint-flowers.yml, which keeps them as a download; they
 * are then saved in apps/sikhe/assets/flowers. Costs about 40 cents.
 * Usage: tsx scripts/paint-flowers.ts <output folder>   (needs OPENAI_API_KEY)
 */
import { mkdir, writeFile } from "node:fs/promises";

const out = process.argv[2] ?? "flowers";
const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error("OPENAI_API_KEY is not set");
await mkdir(out, { recursive: true });

const STYLE =
  "A delicate botanical watercolour illustration of a single flower on a slender stem with one or two leaves, leaning gently, " +
  "soft transparent washes with light pencil outlines and subtle colour blooms, painted on nothing: the background is fully transparent. " +
  "The flower fills the upper part of the frame and the stem runs down and out of the bottom edge. No vase, no ground, no shadow, no text, no signature, no frame.";

const FLOWERS: Record<string, string> = {
  japji: "A white and pale yellow frangipani (plumeria) blossom with five rounded petals and a sunny yellow centre.",
  jaap: "A full, ruffled orange marigold with deep orange centre and fine feathery green leaves.",
  savaiye: "A small spray of white jasmine flowers and closed buds with glossy green leaves.",
  chaupai: "A red hibiscus flower with a long yellow-tipped stamen.",
  anand: "A soft blush-pink rose in full bloom.",
  rehras: "A pink lotus flower in bloom, its petals fading from white to rose, on a tall stem with a curled leaf.",
  sohila: "A blue-violet iris with soft lavender falls and a touch of yellow.",
};

async function paint(name: string, flower: string) {
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2.5-flare",
      prompt: `${STYLE}\n\nFlower: ${flower}`,
      size: "1024x1536",
      quality: "medium",
      background: "transparent",
      output_format: "png",
      n: 1,
    }),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { data?: { b64_json?: string }[] };
  const b64 = body.data?.[0]?.b64_json;
  if (!b64) throw new Error(`${name}: no picture`);
  await writeFile(`${out}/${name}.png`, Buffer.from(b64, "base64"));
  console.log(`Painted ${name}`);
}

const results = await Promise.allSettled(Object.entries(FLOWERS).map(([name, flower]) => paint(name, flower)));
for (const r of results) if (r.status === "rejected") console.error(String(r.reason));
