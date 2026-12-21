/**
 * Paints the art for the front-page preview: a few editorial illustrations and
 * minimal conceptual pieces, each art-directed for one story, in a muted,
 * varied palette. Run by .github/workflows/art-samples.yml, which keeps the
 * pictures as a download on the run's page.
 * Usage: tsx scripts/art-samples.ts <output folder>   (needs OPENAI_API_KEY)
 */
import { mkdir, writeFile } from "node:fs/promises";
import { OpenAiImages } from "@ask-sikhi/core/art";

const out = process.argv[2] ?? "art-samples";
const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error("OPENAI_API_KEY is not set");
await mkdir(out, { recursive: true });

const NEVER =
  "No people and no faces. No text, letters, numbers, signs, logos, flags or watermarks anywhere. No religious symbols. Not a photograph, not photorealistic, no 3D rendering, no glow, no lens flare, no dramatic or cinematic lighting, no sunset, no saturated colour.";
const EDITORIAL =
  "A contemporary editorial spot illustration for a quality weekly newspaper: matte gouache in flat, softly textured shapes, restrained detail, calm natural daylight, muted earthy colours, one clear idea. The subject sits in the centre with generous plain space around it, so the picture can be cropped wide or nearly square.";
const MINIMAL =
  "Minimal conceptual artwork: a few simple flat geometric forms on a plain warm off-white field (#F4F1EA), like a mid-century Swiss poster with no lettering. Very sparse, crisp edges, no texture, no gradients, no shadows beyond flat shapes. The composition is centred so it survives a wide or nearly square crop.";

const PIECES: Record<string, string> = {
  summons: `${EDITORIAL}\n\nPalette: warm ochre (#B08A4A), charcoal (#2E2E2C) and natural linen white, with one small touch of muted burgundy.\n\nSubject: a single folded letter resting on a plain wooden reading stand against a quiet pale wall, a soft band of window light falling across the paper. Still, formal, serious.`,
  court: `${EDITORIAL}\n\nPalette: muted slate blue (#4D6478), pale stone grey and off-white, with a small olive green accent.\n\nSubject: a closed cardboard case file with its cloth ribbon untied and lying loose, resting on the end of a long, empty wooden bench in a tall plain room with one tall window. Quiet relief after a long wait.`,
  circle: `${MINIMAL}\n\nPalette: olive green (#6E7148), warm ochre (#B8893E), muted blue (#56708A), burgundy (#6E2E34) and charcoal (#2B2B2B).\n\nSubject: seven simple chairs seen from directly above, arranged evenly in a circle facing each other, each chair a different one of the palette colours. Conversation between neighbours.`,
  stage: `${EDITORIAL}\n\nPalette: deep burgundy (#5E2A30), warm ochre (#B8893E), charcoal and soft cream, nothing bright.\n\nSubject: an old-fashioned stage microphone on a slim stand in the middle of an empty wooden stage, a heavy burgundy curtain behind it gathered to one side, a soft pool of warm light on the boards. The end of a long tour.`,
  blankets: `${EDITORIAL}\n\nPalette: olive green (#6B7045), warm ochre (#B8893E), oatmeal and soft charcoal, with one muted blue blanket.\n\nSubject: a tidy stack of folded wool blankets beside a brown paper bag holding bread and a few oranges, on a plain wooden table in soft daylight. Care for neighbours in winter.`,
  shelter: `${MINIMAL}\n\nPalette: muted blue (#4F6A85), warm ochre (#B8893E) and charcoal (#2B2B2B).\n\nSubject: a simple open umbrella shape in muted blue held over a small ochre school desk with a closed exercise book on it, a few short charcoal lines of rain falling around but not under the umbrella. Protection for pupils.`,
};

const images = new OpenAiImages(key);
await Promise.all(
  Object.entries(PIECES).map(async ([name, prompt]) => {
    try {
      const picture = await images.paint(`${prompt}\n\n${NEVER}`);
      await writeFile(`${out}/${name}.webp`, picture.data);
      console.log(`Painted ${name}.`);
    } catch (err) {
      console.error(`Couldn't paint ${name}: ${String(err).slice(0, 300)}`);
    }
  }),
);
