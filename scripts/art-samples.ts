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
  collage: `A sophisticated editorial photographic collage, like a cover for a serious weekly magazine: torn and cut-out black-and-white photographic fragments of plain classical stone columns and a tall arched window, layered with a real paper case file tied with a loosened cloth ribbon, on a warm ochre (#B8893E) paper ground with visible paper texture and a few precise hand-cut edges. Restrained, intelligent, lots of calm space. Clearly a collage, never a single photograph.`,
  linocut: `A printmaking-inspired linocut in two inks, deep charcoal (#2B2B2B) and rust red (#8A3B2E), on cream paper (#F1ECE0), with visible carved gouge marks and slightly uneven ink. Subject: the plain front steps and four square pillars of a small-town county courthouse, seen straight on, a single young tree beside it, a wide flat sky. Bold, graphic, serious.`,
  reportage: `Illustrated reportage in loose black ink line and light watercolour wash on white paper, like an artist's sketchbook page drawn on the spot: the inside of a modest community hall being set up before a gathering, folding chairs arranged in a wide circle, a long table with steel tea urns and stacked cups, tall windows, coats on hooks. Muted olive (#6E7148), slate blue and warm grey washes, lots of white paper showing through.`,
  concept: `Minimal conceptual artwork: a few simple flat geometric forms on a plain warm off-white field (#F2EDE2), like a mid-century Swiss poster with no lettering. Very sparse, crisp edges, no texture, no gradients. Subject: one small empty chair facing a long empty table, a single sheet of paper resting on the table, the chair in muted slate blue (#4D6478), the table in charcoal, the paper with one thin burgundy (#6E2E34) line. Centred, so it survives a wide crop.`,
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
