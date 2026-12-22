import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mayIllustrate, showsArt, type Edition, type EditionArticle } from "../src";
import { candidatesFrom, CommonsSearch, photographEdition, smaller } from "../src/magazine/photos";
import { fakeLlm } from "./fakes";

const page = (title: string, extra: { license?: string; width?: number; height?: number; mime?: string; restrictions?: string; artist?: string } = {}) => ({
  title,
  imageinfo: [
    {
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${encodeURIComponent(title)}/1920px-${encodeURIComponent(title)}`,
      thumbwidth: 1920,
      thumbheight: 1000,
      width: extra.width ?? 4000,
      height: extra.height ?? 2500,
      mime: extra.mime ?? "image/jpeg",
      descriptionurl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
      extmetadata: {
        LicenseShortName: { value: extra.license ?? "CC BY-SA 4.0" },
        LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0" },
        Artist: { value: extra.artist ?? '<a href="//commons.wikimedia.org/wiki/User:Pinakpani">Pinakpani</a>' },
        Restrictions: { value: extra.restrictions ?? "" },
        ImageDescription: { value: "Gurdwara <b>Sis Ganj</b> Sahib, Old Delhi" },
      },
    },
  ],
});

describe("candidatesFrom", () => {
  it("keeps only large, landscape, freely licensed photographs", () => {
    const found = candidatesFrom({
      query: {
        pages: [
          page("File:Good.jpg"),
          page("File:Cc0.jpg", { license: "CC0" }),
          page("File:Pd.jpg", { license: "Public domain" }),
          page("File:NonCommercial.jpg", { license: "CC BY-NC 2.0" }),
          page("File:Copyrighted.jpg", { license: "Fair use" }),
          page("File:Portrait.jpg", { width: 2000, height: 3000 }),
          page("File:Small.jpg", { width: 1200, height: 800 }),
          page("File:Drawing.png", { mime: "image/png" }),
          page("File:Person.jpg", { restrictions: "personality" }),
        ],
      },
    });
    expect(found.map((c) => c.title)).toEqual(["File:Good.jpg", "File:Cc0.jpg", "File:Pd.jpg"]);
    expect(found[0]).toMatchObject({ author: "Pinakpani", license: "CC BY-SA 4.0", description: "Gurdwara Sis Ganj Sahib, Old Delhi" });
  });

  it("makes a smaller copy's address from a thumbnail's", () => {
    expect(smaller("https://upload.wikimedia.org/x/1920px-A.jpg?utm_source=x")).toBe("https://upload.wikimedia.org/x/500px-A.jpg?utm_source=x");
  });
});

const article = (extra: Partial<EditionArticle> = {}): EditionArticle => ({
  slug: "sgpc-book",
  kicker: "Heritage",
  headline: "SGPC-run university releases book on Guru Tegh Bahadur Ji",
  dek: "Research papers on the Ninth Master.",
  paragraphs: [{ text: "The book was released at Gurdwara Sis Ganj Sahib in Delhi.", sources: ["a"] }],
  pullQuote: null,
  sources: [],
  tone: "hard",
  readMinutes: 2,
  ...extra,
});

/** Commons, answered from memory: one search result, and any file's bytes. */
function fakeCommons(pages: ReturnType<typeof page>[]) {
  const urls: string[] = [];
  const fetchImpl = (async (url: string) => {
    urls.push(url);
    if (url.includes("api.php")) return new Response(JSON.stringify({ query: { pages } }));
    return new Response(new Uint8Array([0xff, 0xd8, 0xff]));
  }) as typeof fetch;
  return { commons: new CommonsSearch(fetchImpl, 0), urls };
}

describe("photographEdition", () => {
  const edition = (articles: EditionArticle[]): Edition => ({ date: "2026-12-19", issue: 9, generatedAt: "", articles, briefs: [], costUsd: 0 });

  it("saves the chosen photograph with its credit, and leaves a story with nothing to show as text", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "photos-"));
    const { commons, urls } = fakeCommons([page("File:Sis Ganj 1.jpg"), page("File:Sis Ganj 2.jpg")]);
    const { llm, calls } = fakeLlm({
      "edition-photo-brief": [
        { photograph: true, archival: false, subject: "Gurdwara Sis Ganj Sahib, Delhi", searches: ["Gurdwara Sis Ganj Sahib"] },
        { photograph: false, archival: false, subject: "", searches: [] },
      ],
      "edition-photo-pick": [{ choice: 2, alt: "A gurdwara with gold domes.", caption: "Gurdwara Sis Ganj Sahib in Delhi.", year: "", reason: "Clear and level." }],
    });
    const issue = edition([article(), article({ slug: "statement", headline: "A statement" })]);
    await photographEdition(issue, { llm, commons, dir });

    expect(issue.articles[0]!.photo).toEqual({
      file: "2026-12-19/sgpc-book-photo.jpg",
      alt: "A gurdwara with gold domes.",
      caption: "Gurdwara Sis Ganj Sahib in Delhi.",
      credit: "Photograph: Pinakpani / Wikimedia Commons, CC BY-SA 4.0",
      author: "Pinakpani",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
      sourceUrl: "https://commons.wikimedia.org/wiki/File%3ASis%20Ganj%202.jpg",
    });
    expect(issue.articles[1]!.photo).toBeNull();
    expect((await readFile(path.join(dir, "2026-12-19/sgpc-book-photo.jpg"))).length).toBe(3);
    // The pick was made by looking at small copies of both.
    expect(calls.find((c) => c.step === "edition-photo-pick")?.images).toHaveLength(2);
    expect(urls.some((u) => u.includes("500px-"))).toBe(true);
  });

  it("runs no photograph when none is good enough, and never tries a story twice", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "photos-"));
    const { commons } = fakeCommons([page("File:Blurry.jpg")]);
    const { llm, calls } = fakeLlm({
      "edition-photo-brief": [{ photograph: true, archival: false, subject: "Somewhere", searches: ["Somewhere"] }],
      "edition-photo-pick": [{ choice: null, alt: "", caption: "", year: "", reason: "Blurred." }],
    });
    const issue = edition([article()]);
    await photographEdition(issue, { llm, commons, dir });
    expect(issue.articles[0]!.photo).toBeNull();
    await photographEdition(issue, { llm, commons, dir });
    expect(calls).toHaveLength(2);
  });
});

describe("archival photographs", () => {
  it("keeps smaller, upright old prints only when looking for archival photographs, and credits them with their date", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "sikhe-photo-"));
    const old = page("File:Akal Takht 1858.jpg", { width: 1200, height: 1440 });
    expect(candidatesFrom({ query: { pages: [old] } })).toHaveLength(0);
    expect(candidatesFrom({ query: { pages: [old] } }, { archival: true })).toHaveLength(1);
    const { commons } = fakeCommons([old]);
    const { llm, calls } = fakeLlm({
      "edition-photo-brief": [{ photograph: true, archival: true, subject: "Akal Takht, Amritsar", searches: ["Akal Takht 19th century photograph"] }],
      "edition-photo-pick": [{ choice: 1, alt: "The Akal Takht in an old photograph.", caption: "The Akal Takht in Amritsar, about 1858.", year: "about 1858", reason: "A clean old print." }],
    });
    const issue: Edition = { date: "2026-12-19", issue: 1, generatedAt: "", articles: [article()], briefs: [], costUsd: 0 };
    await photographEdition(issue, { llm, commons, dir });
    expect(issue.articles[0]!.photo).toMatchObject({ archival: true, year: "about 1858", credit: "Archival photograph: Pinakpani, about 1858. CC BY-SA 4.0, via Wikimedia Commons" });
    expect(String(calls.find((c) => c.step === "edition-photo-pick")?.messages[0]!.content)).toContain("Archival photograph wanted: yes");
  });
});

describe("mayIllustrate and showsArt", () => {
  const photo = { file: "", alt: "", caption: "", credit: "", author: "", license: "", licenseUrl: null, sourceUrl: "" };
  it("makes artwork only once the photo desk has found nothing", () => {
    expect(mayIllustrate({ photo: null })).toBe(true);
    expect(mayIllustrate({})).toBe(false);
    expect(mayIllustrate({ photo })).toBe(false);
    expect(mayIllustrate({ photo, prefersArt: true })).toBe(true);
    expect(mayIllustrate({ prefersArt: true })).toBe(false);
  });
  it("shows only labelled art-desk artwork, and over a photograph only when chosen", () => {
    const art = { file: "a.webp", alt: "", caption: "", medium: "collage", label: "Photographic collage: AI-generated for Sikhe." };
    expect(showsArt({ photo: null, art })).toBe(true);
    expect(showsArt({ photo, art })).toBe(false);
    expect(showsArt({ photo, art, prefersArt: true })).toBe(true);
    expect(showsArt({ photo, art: null, prefersArt: true })).toBe(false);
    expect(showsArt({ photo: null, art: { file: "old.webp", alt: "", caption: "" } })).toBe(false);
  });
});
