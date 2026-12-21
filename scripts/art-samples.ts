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
  windsor: `Contemporary editorial illustration with the feel of a three-colour risograph print: indigo (#2F3E6B), terracotta (#B5583A) and ochre (#C49A45) inks on sandstone paper (#E9DCC4), soft grain and slightly offset registration. Scene: the brick doorway of a community centre on a snowy sidewalk in a Canadian riverside city in winter daylight; a hand trolley stacked with folded blankets, their edges finished with a geometric phulkari-style embroidered border; a large steel pot steaming on a folding table; bare maple trees and, beyond, a wide river with a long steel bridge. Calm, generous, contemporary.`,
  london: `A contemporary photographic collage for a serious magazine: black-and-white photographic cut-outs of a London street, a Georgian stone doorway with a fanlight, black iron railings and a fragment of a red double-decker bus, layered with a cream paper case file tied loosely with string, on a deep maroon (#6B2430) paper ground. Along one edge runs a torn photographic strip of geometric phulkari embroidery, ochre and magenta thread on maroon cloth. Precise hand-cut edges, real paper shadows, generous empty space. Clearly a collage, never one photograph.`,
  yuba: `An artistic graphic composition inspired by 1970s South Asian film-poster design and Swiss modernism, with no lettering at all: a coarse halftone-printed black-and-white photograph of a long straight road through peach orchards in California's Sacramento Valley, framed by bold flat blocks of indigo (#26355E), olive (#6B6E3A) and sandstone (#D9C3A0), with one thin terracotta (#B5583A) circle. Serious and calm, not dramatic.`,
  hayes: `Contemporary illustration in gouache and coloured pencil, in olive (#6B7045), sandstone, indigo and a touch of maroon: a long table in a modern community hall in suburban west London, set for an interfaith gathering, with steel teacups, a large chai urn, plates of samosas and biscuits, and a folded phulkari cloth in ochre and magenta laid along it as a runner; mismatched chairs; tall windows looking out on brick semi-detached houses and a bus shelter. Warm natural daylight, quietly observed.`,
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
