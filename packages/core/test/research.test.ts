import { describe, expect, it } from "vitest";
import { describedArticle, research, rewriteArticle, sameCopy, type LlmUsage, type NewsItem } from "../src";
import { fakeLlm } from "./fakes";

const item = (id: string, title: string, source = "The Tribune"): NewsItem => ({
  id, title, source, url: `https://example.org/${id}`, feedId: "x", language: "en", publishedAt: "2026-12-23T08:00:00Z", snippet: "", categories: ["panth"], image: null,
  place: { name: "Delhi", region: "India", lat: 28.6, lng: 77.2 }, interest: 3, tone: "neutral", kind: null, appeal: 3, beat: "justice", summary: null, event: null, america: false, relevance: 3, rated: "model",
});
const report = (seed: string, sentences = 40) => Array.from({ length: sentences }, (_, n) => `${seed} detail number${String.fromCharCode(97 + (n % 26))}${String.fromCharCode(97 + (n >> 3))} was described to the court by lawyers.`).join(" ");
const story = item("t", "Trial adjourned as witness seeks virtual testimony");

describe("describedArticle", () => {
  const page = (o: object) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
  const body = "The court adjourned the case until January after hearing both sides.\nThe witness asked to give evidence by video link from abroad.";
  it("reads the article from the page's description of itself", () => {
    expect(describedArticle(page({ "@graph": [{ "@type": "NewsArticle", articleBody: body }] }))).toHaveLength(2);
  });
  it("leaves alone an article the publisher marks as not free to read", () => {
    expect(describedArticle(page({ articleBody: body, isAccessibleForFree: "False" }))).toEqual([]);
  });
});

describe("sameCopy", () => {
  it("spots one agency report run by two outlets, and tells different reports apart", () => {
    expect(sameCopy(report("Agency"), `NEW DELHI: ${report("Agency")} Read on.`)).toBe(true);
    expect(sameCopy(report("Agency"), "The families waited outside the court through the morning and said they had hoped for a verdict this year.")).toBe(false);
  });
});

describe("research", () => {
  it("reads other outlets' reports and background, skipping copies, teasers, look-alikes and outlets that don't report", async () => {
    const results = [item("a", "Tytler case put off"), item("b", "Same agency copy", "ANI"), item("c", "Charges framed in 2024"), item("d", "Only a teaser"), item("e", "Another athlete entirely"), item("w", "Encyclopedia", "Wikipedia")];
    const texts: Record<string, string> = { a: report("Hearing"), b: report("Hearing"), c: report("Charges"), d: "Subscribe to read.", e: report("Athlete") };
    const { llm } = fakeLlm({
      "edition-research": [{ event: ["Tytler trial"], background: ["Tytler charges"] }],
      "edition-research-sort": [{ reports: [{ id: "a", use: "event" }, { id: "b", use: "event" }, { id: "c", use: "background" }, { id: "e", use: "unrelated" }] }],
      "edition-research-pick": [{ picks: [{ id: "a", use: "event" }, { id: "b", use: "event" }, { id: "c", use: "background" }, { id: "d", use: "event" }, { id: "e", use: "event" }, { id: "w", use: "background" }] }],
    });
    const usages: LlmUsage[] = [];
    const found = await research({ llm, stories: [story], have: [], search: async (...args: unknown[]) => (args.length === 1 ? results : []), fetchText: async (i) => [texts[i.id]!], accept: (i) => i.source !== "Wikipedia", usages });
    expect(found.map((f) => [f.story.id, f.background])).toEqual([["a", false], ["c", true]]);
    // Background never decides where the story happened.
    expect(found[1]!.story.place).toBeNull();
    expect(usages).toHaveLength(3);
  });
});

describe("rewriteArticle", () => {
  const para = (text: string) => ({ text, sources: ["S1"], subhead: null });
  const sound = (n: number) => para(`Lawyers for the families told the judge about matter ${"abcdefghijkl"[n]} at length, and the judge listened before setting the next date. `.repeat(3));
  const draft = (paragraphs: object[]) => ({ event: "", place: null, documents: [], kicker: "Justice", headline: "Court Puts Off Trial Until January", banner: "Trial Put Off", dek: "A witness wants to testify by video.", keyPoints: [], pullQuote: null, paragraphs });
  const base = { stories: [story], kind: "feature" as const, search: async () => [], fetchText: async () => [report("Hearing", 60)] };
  const none = { "edition-research": () => ({ event: [], background: [] }) };

  it("prints nothing when the reporting is only a headline or two", async () => {
    const { llm, calls } = fakeLlm(none);
    const { article } = await rewriteArticle({ ...base, llm, fetchText: async () => [] });
    expect(article).toBeNull();
    expect(calls.some((c) => c.step === "edition-article")).toBe(false);
  });

  it("cuts a paragraph the fact checker keeps rejecting, and only that one", async () => {
    const { llm } = fakeLlm({
      ...none,
      "edition-article": () => draft([...Array.from({ length: 11 }, (_, n) => sound(n)), para("The judge himself blamed the families for the delay.")]),
      "edition-check": () => ({ problems: [{ part: "P12", problem: "No source says the judge blamed the families.", verdict: "wrong" }, { part: "P2", problem: "Loosely worded, but supported.", verdict: "fine" }] }),
    });
    const { article } = await rewriteArticle({ ...base, llm });
    expect(article!.paragraphs).toHaveLength(11);
    expect(JSON.stringify(article)).not.toContain("blamed");
  });

  it("prints nothing when what survives is too short", async () => {
    const { llm } = fakeLlm({ ...none, "edition-article": () => draft([sound(0), sound(1)]), "edition-check": () => ({ problems: [] }) });
    expect((await rewriteArticle({ ...base, llm })).article).toBeNull();
  });
});
