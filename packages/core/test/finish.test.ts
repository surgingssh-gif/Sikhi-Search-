import { describe, expect, it } from "vitest";
import { placeOf, writeEdition, type NewsItem } from "../src";
import { mapPlaceOf } from "../src/magazine/art";
import { danglingOpenings, missingIntroductions, repeatedFigures, withoutCut } from "../src/magazine/finish";
import { officialLinks } from "../src/news/news";
import type { EditionArticle } from "../src";
import { fakeLlm } from "./fakes";

const p = (text: string, subhead: string | null = null) => ({ text, sources: ["S1"], subhead });
const globe = "Gurpatwant Singh Pannun, general counsel of Sikhs for Justice, spoke in Toronto. Pannun told reporters that Ottawa must wake up. Prime Minister Narendra Modi arrived from New Delhi.";

describe("gaps left by cuts", () => {
  it("catches a surname whose introduction was cut, as in the Dec 24 London story", () => {
    const text = [p("Sikhs protested in London."), p(`Pannun told reporters, "The Canadian government has to wake up."`)];
    expect(missingIntroductions(text, [globe])).toEqual([{ name: "Pannun", fullName: "Gurpatwant Singh Pannun", paragraph: 1 }]);
    expect(missingIntroductions([p("Gurpatwant Singh Pannun, a lawyer, came."), text[1]!], [globe])).toEqual([]);
  });
  it("catches others only when they speak, and never takes a city for a person", () => {
    expect(missingIntroductions([p("On Friday Modi said the visit went well.")], [globe]).map((m) => m.fullName)).toEqual(["Narendra Modi"]);
    expect(missingIntroductions([p("The visit pleased Delhi. Officials in Delhi agreed.")], [globe])).toEqual([]);
    // A name inside a quotation is someone else's word for it.
    expect(missingIntroductions([p(`One sign read "Pannun is right" in large letters.`)], [globe])).toEqual([]);
  });
  it("moves a crosshead to what is left of its section, and drops one with nothing under it", () => {
    const all = [p("Opening."), p("Cut.", "The case"), p("Rest of the case."), p("Cut too.", "Toronto"), p("Next.", "What now")];
    const { kept, afterCut } = withoutCut(all, (n) => n === 1 || n === 3);
    expect(kept.map((x) => [x.subhead, x.text])).toEqual([[null, "Opening."], ["The case", "Rest of the case."], ["What now", "Next."]]);
    expect([...afterCut]).toEqual([1, 2]);
  });
  it("finds a pronoun left with nobody before it", () => {
    expect(danglingOpenings([p("They marched."), p("He agreed."), p("He left.")], new Set([1]))).toEqual([0, 1]);
  });
  it("finds a figure repeated through a story, but not years or a figure given twice", () => {
    expect(repeatedFigures([p("31% in 2024."), p("The 31 per cent."), p("Some 31 percent in 2024."), p("In 2024.")])).toEqual(["31%"]);
    expect(repeatedFigures([p("31%"), p("31%")])).toEqual([]);
  });
});

describe("where a story happened", () => {
  const story = (place: string | null | undefined) =>
    ({ headline: "Minister Says Ahmedabad Gurdwara Faces Notice", dek: "", paragraphs: [{ text: "A minister spoke in Ferozepur.", sources: [] }], sources: [{ id: "a", place: "Ferozepur", at: { lat: 30.9, lng: 74.6 } }], ...(place === undefined ? {} : { place }) }) as unknown as EditionArticle;
  it("puts the Ahmedabad gurdwara in Ahmedabad", () => {
    expect(mapPlaceOf(story("Ahmedabad"))?.name).toBe("Ahmedabad");
    expect(mapPlaceOf(story(undefined))?.name).toBe("Ahmedabad");
  });
  it("draws no map rather than the wrong town", () => {
    expect(mapPlaceOf(story(null))).toBeNull();
    expect(mapPlaceOf(story("Vastral"))).toBeNull();
  });
  it("takes a place only if the reporting names it", () => {
    expect(placeOf({ town: "Ahmedabad", area: "Gujarat" }, ["A gurdwara in Ahmedabad, Gujarat."])).toBe("Ahmedabad");
    expect(placeOf({ town: "Surat", area: "Gujarat" }, ["A gurdwara in Gujarat."])).toBe("Gujarat");
    expect(placeOf({ town: "Surat", area: null }, ["A gurdwara."])).toBeNull();
  });
});

describe("official documents", () => {
  it("keeps only real documents from the page's own links", () => {
    const html = `<a href="https://www150.statcan.gc.ca/n1/daily-quotidien/261223/dq261223a-eng.htm">the <b>survey</b></a>
      <a href="https://twitter.com/x/status/1">post</a><a href="https://www.gov.uk/">GOV.UK</a><a href="/about/us-page">About</a>
      <a href="https://www.canlii.org/en/ca/scc/doc/2006/2006scc6/2006scc6.html#top">ruling</a><a href="javascript:void(0)">x</a>`;
    expect(officialLinks(html, "https://news.example/story")).toEqual([
      { title: "the survey", url: "https://www150.statcan.gc.ca/n1/daily-quotidien/261223/dq261223a-eng.htm" },
      { title: "ruling", url: "https://www.canlii.org/en/ca/scc/doc/2006/2006scc6/2006scc6.html" },
    ]);
  });
});

describe("the last read", () => {
  const item = (id: string, title: string): NewsItem =>
    ({ id, title, url: `https://example.org/${id}`, source: `Outlet ${id}`, feedId: "x", language: "en", publishedAt: "2026-12-24T08:00:00Z", snippet: "", categories: ["panth"], image: null, place: null, interest: 3, tone: "neutral", kind: null, appeal: 3, beat: "rights", summary: null, event: id, america: true, relevance: 3, rated: "model" }) as NewsItem;
  const items = [item("t", "Sikhs protest Modi rally in Toronto"), item("b", "Langar hall opens"), item("c", "Scholarship won"), item("d", "Bhangra title"), item("e", "Parade route set")];
  const run = async (fix: string, editor: () => unknown = () => ({ problems: [], publish: true })) => {
    const { llm } = fakeLlm({
      "edition-plan": [{ cover: { storyIds: ["t"] }, features: [], briefs: [] }],
      "edition-article": () => ({
        event: "Sikhs protested in Toronto", place: { town: "Toronto", area: "Ontario" }, documents: ["D9"], kicker: "Protest", headline: "Sikhs Protest Outside Modi Rally in Toronto", banner: "Sikhs Protest Modi", dek: "They called for justice.", keyPoints: [], pullQuote: null,
        paragraphs: [
          p("Sikhs protested in Toronto on Friday."),
          // Its number isn't in the source, so it is cut, and the introduction with it.
          p("Gurpatwant Singh Pannun, general counsel of Sikhs for Justice, led 9,000 people."),
          p("Pannun told reporters that Ottawa must wake up."),
        ],
      }),
      "edition-check": () => ({ problems: [] }),
      "edition-finish": () => ({ fixes: [{ part: "P2", text: fix, sources: ["S1"] }], sikhVoice: "Gurpatwant Singh Pannun", otherEvents: [] }),
      "edition-editor": editor,
      "edition-briefs": [{ briefs: [] }],
    });
    const edition = await writeEdition({ llm, items, fetchText: async (i) => (i.id === "t" ? [globe.repeat(8)] : []), date: "2026-12-24", issue: 1, shortest: 0, now: () => Date.parse("2026-12-24T12:00:00Z") });
    return { held: edition.held, article: edition.articles[0]!, flags: Object.values(edition.flags ?? {})[0] ?? [] };
  };
  it("introduces him again after the cut", async () => {
    const { article, flags } = await run("Gurpatwant Singh Pannun, general counsel of Sikhs for Justice, told reporters that Ottawa must wake up.");
    expect(article.paragraphs.map((x) => x.text)[1]).toMatch(/^Gurpatwant Singh Pannun, general counsel/);
    expect(article.place).toBe("Toronto");
    expect(article.documents).toBeUndefined();
    expect(flags.join(" ")).not.toMatch(/without being introduced|No Sikh person/);
    expect(flags.join(" ")).toMatch(/1 paragraph was cut/);
  });
  it("holds a story back when the editor says so, or can't read it", async () => {
    const fix = "Gurpatwant Singh Pannun, general counsel of Sikhs for Justice, told reporters that Ottawa must wake up.";
    expect((await run(fix)).held).toEqual({});
    expect(Object.values((await run(fix, () => ({ problems: ["It states a claim as fact."], publish: false }))).held!)).toEqual(["It states a claim as fact."]);
    expect(Object.values((await run(fix, () => { throw new Error("busy"); })).held!)[0]).toMatch(/couldn't be done/);
  });
  it("tells the editor when a correction doesn't stand up", async () => {
    const { article, flags } = await run("Gurpatwant Singh Pannun, 58, told reporters that Ottawa must wake up.");
    expect(article.paragraphs[1]!.text).toBe("Pannun told reporters that Ottawa must wake up.");
    expect(flags.join(" ")).toMatch(/"Pannun" is named in paragraph 2 without being introduced/);
  });
});
