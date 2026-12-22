import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { artLabel, drawMap, illustrateEdition, mapPlaceOf, MEDIA, openMedia, varied, type ImageMaker } from "../src/magazine/art";
import type { Edition, EditionArticle } from "../src";
import { fakeLlm } from "./fakes";

const article = (extra: Partial<EditionArticle> = {}): EditionArticle => ({
  slug: "masters-meet",
  kicker: "Achievement",
  headline: "At 104, a runner leads Punjab's masters meet",
  dek: "Athletes aged 35 to 104 met in Ferozepur.",
  paragraphs: [
    { text: "Athletes from across Punjab gathered at the stadium in Ferozepur for two days.", sources: ["a"] },
    { text: "The oldest, at 104, ran the 100 metres.", sources: ["a"] },
  ],
  pullQuote: null,
  sources: [
    { id: "x", outlet: "The Tribune", title: "Punjab", url: "https://example.org/x", publishedAt: null, place: "Punjab", at: { lat: 31, lng: 75 } },
    { id: "a", outlet: "Khalsa Vox", title: "Masters meet", url: "https://example.org/a", publishedAt: null, place: "Ferozepur", at: { lat: 30.92, lng: 74.61 } },
  ],
  tone: "good",
  readMinutes: 2,
  ...extra,
});

// Drawing a map reads the world map and takes a few seconds.
describe("maps", { timeout: 60_000 }, () => {
  it("maps the town the story names, never a whole country or a town it doesn't mention", () => {
    expect(mapPlaceOf(article())).toEqual({ name: "Ferozepur", lat: 30.92, lng: 74.61 });
    expect(mapPlaceOf(article({ dek: "Athletes aged 35 to 104 met.", paragraphs: [{ text: "Athletes gathered in Punjab.", sources: ["a"] }] }))).toBeNull();
    // A source tagged only with its country: the first town the story names.
    const barrie = article({ headline: "Teens charged after attack on a bus", dek: "Police in Barrie say three were charged.", sources: [{ ...article().sources[0]!, place: "Canada", at: { lat: 56, lng: -106 } }] });
    expect(mapPlaceOf(barrie)).toMatchObject({ name: "Barrie" });
    // A town in the headline wins, and an institution never stands for its town.
    const khara = article({ headline: "Gurdwara reopens in Gujranwala", dek: "The Akal Takht Jathedar led the ceremony.", paragraphs: [{ text: "The SGPC and the Akal Takht sent a delegation.", sources: ["a"] }], sources: [] });
    expect(mapPlaceOf(khara)).toMatchObject({ name: "Gujranwala" });
    expect(mapPlaceOf({ ...khara, headline: "A gurdwara reopens" })).toBeNull();
  });

  it("draws a small, labelled engraved map", () => {
    const svg = drawMap({ name: "Ferozepur", lat: 30.92, lng: 74.61 });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("FEROZEPUR");
    expect(svg).toContain("PAKISTAN");
    expect(svg).toContain("Amritsar");
    expect(svg.length).toBeLessThan(150_000);
  });
});

describe("illustrateEdition", { timeout: 60_000 }, () => {
  // The photo desk has looked at both stories and found nothing.
  const edition = (): Edition => ({
    date: "2026-11-16",
    issue: 7,
    generatedAt: "",
    articles: [article({ photo: null }), article({ slug: "second", headline: "A second story", photo: null })],
    briefs: [],
    costUsd: 0,
  });
  const painter = (): ImageMaker & { prompts: string[] } => {
    const p = {
      prompts: [] as string[],
      async paint(prompt: string) {
        p.prompts.push(prompt);
        return { data: Buffer.from("picture"), mediaType: "image/webp" as const };
      },
    };
    return p;
  };
  const brief = { medium: "collage" as const, colours: ["maroon", "sandstone"], cultural: true, scene: "Cut-out photographs of a track and running shoes on maroon paper.", alt: "A collage of a running track.", caption: "Artwork about a masters athletics meet." };

  it("makes and checks artwork labelled by medium, and leaves out a piece that fails twice", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "sikhe-art-"));
    let reviews = 0;
    const { llm, calls } = fakeLlm({
      "edition-art": () => brief,
      // The first story's piece passes; the second's fails both times.
      "edition-art-review": () => (++reviews === 1 ? { ok: true, problems: [] } : { ok: false, problems: ["It contains lettering"] }),
    });
    const images = painter();
    const e = edition();
    await illustrateEdition(e, { llm, images, dir });
    const [first, second] = e.articles;
    expect(first!.art).toEqual({
      file: "2026-11-16/masters-meet-art.webp",
      alt: brief.alt,
      caption: brief.caption,
      medium: "collage",
      colours: ["maroon", "sandstone"],
      cultural: true,
      label: "Photographic collage: AI-generated for Sikhe. Not a photograph of the event.",
    });
    expect(await readFile(path.join(dir, first!.art!.file), "utf8")).toBe("picture");
    expect(first!.map?.file).toBe("2026-11-16/masters-meet-map.svg");
    expect(second!.art).toBeNull();
    expect(images.prompts).toHaveLength(3);
    expect(images.prompts[0]).toContain(MEDIA.collage.prompt);
    expect(images.prompts[0]).toContain("maroon (#6B2430)");
    expect(images.prompts[0]).toContain(brief.scene);
    // The second story's art director is told what the issue already uses, and the
    // same medium is not used twice even when the art director asks for it.
    const directions = calls.filter((c) => c.step === "edition-art").map((c) => String(c.messages[0]!.content));
    expect(directions[0]).toContain("Media still open: risograph, collage,");
    expect(directions[1]).not.toMatch(/Media still open:[^\n]*collage/);
    expect(directions[1]).toContain(`Already shows: ${brief.alt}`);
    expect(directions[1]).toContain("Colours already led with: maroon");
    expect(images.prompts[1]).not.toContain(MEDIA.collage.prompt);

    // A second run leaves what was tried alone.
    await illustrateEdition(e, { llm, images, dir });
    expect(images.prompts).toHaveLength(3);
  });

  const photo = (caption: string) => ({ file: "x.jpg", alt: "", caption, credit: "", author: "", license: "", licenseUrl: null, sourceUrl: caption });
  const passes = { "edition-art": () => brief, "edition-art-review": () => ({ ok: true, problems: [] }) };
  const five = (): Edition => ({ ...edition(), articles: ["a", "b", "c", "d", "e"].map((slug) => article({ slug, headline: `Story ${slug}`, photo: photo(slug) })) });

  it("waits until the photo desk has looked at every story", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "sikhe-art-"));
    const images = painter();
    const e = edition();
    e.articles[0]!.photo = photo("x");
    delete e.articles[1]!.photo;
    await illustrateEdition(e, { llm: fakeLlm(passes).llm, images, dir });
    expect(e.articles.map((a) => a.artTried)).toEqual([undefined, undefined]);
    expect(images.prompts).toHaveLength(0);
  });

  it("fills gaps first, then gives the most generic photographs to artwork, keeping the photographs", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "sikhe-art-"));
    const images = painter();
    const e = five();
    // Marked as having no artwork by the build from before the art desk.
    Object.assign(e.articles[3]!, { photo: null, art: null });
    const { llm } = fakeLlm({ ...passes, "edition-art-choice": () => ({ order: ["made-up", "b", "a", "c", "e"] }) });
    await illustrateEdition(e, { llm, images, dir });
    expect(e.articles.filter((a) => a.art?.medium).map((a) => a.slug)).toEqual(["b", "d"]);
    expect(e.articles[1]).toMatchObject({ prefersArt: true, photo: { caption: "b" } });
    expect(e.articles.every((a) => a.artTried)).toBe(true);
    await illustrateEdition(e, { llm, images, dir });
    expect(images.prompts).toHaveLength(2);
  });

  it("tries again next time when a painting couldn't be made, without choosing again", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "sikhe-art-"));
    const e = five();
    const { llm, calls } = fakeLlm({ ...passes, "edition-art-choice": () => ({ order: ["a", "b", "c", "d", "e"] }) });
    await illustrateEdition(e, { llm, images: { paint: async () => Promise.reject(new Error("busy")) }, dir });
    expect(e.articles[0]!.artTried).toBeUndefined();
    await illustrateEdition(e, { llm, images: painter(), dir });
    expect(e.articles.filter((a) => a.art?.medium).map((a) => a.slug)).toEqual(["a", "b"]);
    expect(calls.filter((c) => c.step === "edition-art-choice")).toHaveLength(1);
  });

  it("draws only maps without an image model", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "sikhe-art-"));
    const e = edition();
    await illustrateEdition(e, { llm: fakeLlm({}).llm, dir });
    expect(e.articles[0]!.map).not.toBeNull();
    expect(e.articles[0]!.art).toBeUndefined();
  });
});

describe("the art desk's variety rules", () => {
  it("uses every medium once before any repeats", () => {
    expect(openMedia([])).toHaveLength(7);
    expect(openMedia(["collage", "linocut"])).not.toContain("collage");
    expect(openMedia(Object.keys(MEDIA) as never)).toHaveLength(7);
  });

  it("moves a used medium and a used leading colour, and caps cultural details", () => {
    const issue = { media: ["collage" as const], leads: ["maroon" as const], cultural: 2, shows: [] };
    const v = varied({ medium: "collage", colours: ["maroon", "ochre"], cultural: true }, issue);
    expect(v.medium).not.toBe("collage");
    expect(v.colours).toEqual(["ochre", "maroon"]);
    expect(v.cultural).toBe(false);
  });

  it("labels each medium, saying collage is not a photograph", () => {
    expect(artLabel("linocut")).toBe("Linocut-style print: AI-generated for Sikhe.");
    expect(artLabel("poster")).toContain("Not a photograph of the event.");
  });
});
