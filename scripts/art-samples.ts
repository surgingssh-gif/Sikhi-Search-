/**
 * Paints one scene in several candidate art styles, to compare before
 * changing the paper's house style. Run by .github/workflows/art-samples.yml,
 * which keeps the pictures as a download on the run's page.
 * Usage: tsx scripts/art-samples.ts <output folder>   (needs OPENAI_API_KEY)
 */
import { mkdir, writeFile } from "node:fs/promises";
import { HOUSE_STYLES, OpenAiImages } from "@ask-sikhi/core/art";

const out = process.argv[2] ?? "art-samples";
const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error("OPENAI_API_KEY is not set");
await mkdir(out, { recursive: true });

const NEVER = "No text, letters, numbers, signs, logos, flags or watermarks anywhere. No religious symbols. Not a photograph, not photorealistic, no 3D rendering. No faces in detail.";
const SCENE =
  "Scene: a small white gurdwara on a quiet street in the early evening, marigold garlands framing its doorway, shoes lined neatly at the entrance, a lit window, two small distant figures in dastaars walking toward it, trees and a wide sky.";
const STYLES: Record<string, string> = {
  graphite:
    "A highly detailed, realistic graphite pencil drawing in the manner of a courtroom or reportage artist: accurate perspective and proportions, true-to-life light and shadow, fine shading and texture, on off-white paper. Clearly a hand drawing, not a photograph.",
  charcoal:
    "A realistic charcoal drawing with rich tonal range: lifelike architecture and natural light, soft smudged shadows and crisp highlights, observed from life, on textured paper. Clearly drawn by hand, not a photograph.",
  painting:
    "A realistic oil painting in a documentary, naturalistic style: true-to-life colours, light and proportions, visible but restrained brushwork, like a contemporary realist painter's view of an ordinary street. Clearly a painting, not a photograph.",
};

const images = new OpenAiImages(key);
await Promise.all(
  Object.entries(STYLES).map(async ([name, style]) => {
    try {
      const picture = await images.paint(`${style}\n\n${SCENE}\n\n${NEVER}`);
      await writeFile(`${out}/${name}.webp`, picture.data);
      console.log(`Painted ${name}.`);
    } catch (err) {
      console.error(`Couldn't paint ${name}: ${String(err).slice(0, 300)}`);
    }
  }),
);
