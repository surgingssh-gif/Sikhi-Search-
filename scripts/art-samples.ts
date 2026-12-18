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
  current: HOUSE_STYLES.sunlit,
  gouache:
    "A contemporary editorial illustration for a serious newspaper, painted in matte gouache: simplified shapes, soft natural light, a restrained palette of muted earth tones (ochre, sage, clay, slate, cream), subtle brush texture, calm and thoughtful. Daylight, not dusk.",
  inkwash: "A newspaper illustrator's reportage drawing: confident loose ink lines with a few soft transparent watercolour washes, lots of airy white paper, understated colour, observed and human.",
  linocut: "A linocut print in black ink and one muted accent colour (deep red) on off-white paper: carved lines, strong contrast, simple composition, like a woodcut in a quality newspaper.",
  flat: "A clean, modern flat editorial illustration: geometric simplified shapes, no outlines, a sophisticated muted palette (dusty blue, warm sand, terracotta, soft green), subtle paper grain, balanced composition with plenty of negative space.",
  pencil: "A soft coloured-pencil editorial illustration: gentle hatching, warm muted colours on cream paper, quiet and detailed, like a magazine's feature illustration.",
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
