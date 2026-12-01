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
  sunlit: HOUSE_STYLES.sunlit,
  miniature:
    "An illustration inspired by Punjab's Pahari and Sikh-era miniature painting: flat perspective, rich mineral pigments (lapis blue, vermilion, gold ochre, malachite green), fine brushwork, a thin decorative floral border, architecture and gardens.",
  poster:
    "A mid-century travel poster painted in gouache: bold simplified shapes, matte painted texture, a limited warm palette of terracotta, ochre, deep teal and cream, a strong silhouette and a dramatic sky, timeless and dignified.",
  riso: "A risograph-printed editorial illustration: two or three overprinted spot inks (fluorescent pink, teal and warm yellow) with visible grain, slight misregistration and halftone dots, simple bold shapes on off-white paper.",
  papercut: "A layered cut-paper illustration: shapes cut from matte coloured papers stacked in layers with soft shadows between them, gentle depth, a warm palette, handcrafted and calm.",
  inkwash: "A loose ink-line drawing with soft watercolour washes: confident pen lines, airy white paper, a few transparent colours, like a newspaper illustrator's reportage sketchbook.",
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
