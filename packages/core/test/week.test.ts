import { describe, expect, it } from "vitest";
import { matchScore, pickWeek, searchEntries, searchStories, type Edition, type JsonLlm } from "../src/index";

const article = (slug: string, headline: string, text: string, dek = "A summary.") => ({ slug, kicker: "Rights", headline, dek, paragraphs: [{ text, sources: ["S1"] }], pullQuote: null, sources: [{ id: slug, outlet: "CBC", title: headline, url: "https://example.com", publishedAt: null, place: "Ottawa" }], tone: "hard" as const, readMinutes: 1 });
const edition = (date: string, ...articles: ReturnType<typeof article>[]): Edition => ({ date, issue: 1, generatedAt: `${date}T10:00:00Z`, articles, briefs: [], costUsd: 0 });

const EDITIONS = [
  edition("2026-12-23", article("asylum", "Court Upholds Asylum Denial", "The Ninth Circuit ruled on Tuesday."), article("mela", "Community Mela Draws Crowds", "Families shared langar.")),
  edition("2026-12-18", article("nijjar", "Trial Date Set in Nijjar Case", "Four men will be tried in Surrey next year.", "The U.S. is watching.")),
  edition("2026-11-12", article("old", "Turban Ruling in Quebec", "A judge spoke about protests and Nijjar's work.")),
];

/** Picks these stories; each line is `why`, or what `again` says once the first was turned down. */
const editor = (stories: { id: string; weight: "urgent" | "major" | "minor"; reach?: "few"; why: string; again?: string }[], supported: (line: string) => boolean = () => true) => {
  const asked: { step: string; content: string }[] = [];
  const llm = {
    completeJson: async (req: { step: string; messages: { content: string }[] }) => {
      const content = req.messages[0]!.content;
      asked.push({ step: req.step, content });
      const parts = [...content.matchAll(/<story id="(\w+)">([\s\S]*?)<\/story>/g)].map((m) => ({ id: m[1]!, text: m[2]! }));
      const data =
        req.step === "week"
          ? { stories }
          : req.step === "week-lines"
            ? { lines: parts.map((p) => { const x = stories.find((o) => o.id === p.id)!; return { id: p.id, why: p.text.includes("<turned-down>") ? (x.again ?? x.why) : x.why }; }) }
            : { lines: parts.map((p) => ({ id: p.id, evidence: "not in it", supported: supported(/<line>(.*)<\/line>/.exec(p.text)![1]!) })) };
      return { data, usage: { costUsd: 0.01 } };
    },
  } as unknown as JsonLlm;
  return { llm, asked };
};

describe("the week's most important stories", () => {
  it("offers only the last seven days, and keeps no minor, repeated or unknown story", async () => {
    const { llm, asked } = editor([
      { id: "W3", weight: "urgent", why: "Four men face trial over his killing." },
      { id: "W3", weight: "urgent", why: "Again." },
      { id: "W2", weight: "minor", why: "A mela." },
      { id: "W9", weight: "major", why: "Nothing." },
      { id: "W1", weight: "major", why: "It binds courts in 90 places." },
    ]);
    const picked = await pickWeek(EDITIONS, llm);
    expect(asked[0]!.content).not.toContain("Quebec");
    expect(picked!.week).toMatchObject({ from: "2026-12-17", to: "2026-12-23" });
    // The number 90 isn't in the article, so that line goes and the story stays.
    expect(picked!.week.stories).toEqual([
      { date: "2026-12-18", slug: "nijjar", why: "Four men face trial over his killing." },
      { date: "2026-12-23", slug: "asylum", why: null },
    ]);
  });
});

describe("the lines on why a story matters", () => {
  it("are dropped when the checker can't find them in the article, and stories that touch only a few are left out", async () => {
    const { llm } = editor([{ id: "W3", weight: "major", why: "It sets a rule for everyone." }, { id: "W1", weight: "major", reach: "few", why: "One man." }], () => false);
    const picked = await pickWeek(EDITIONS, llm);
    expect(picked!.week.stories).toEqual([{ date: "2026-12-18", slug: "nijjar", why: null }]);
    // The choice, then three tries of a line and its check.
    expect(picked!.costUsd).toBeCloseTo(0.07);
  });
  it("are written from the whole article, and written again with the reason when turned down", async () => {
    const { llm, asked } = editor([{ id: "W3", weight: "major", why: "It is a rare step.", again: "Four men will be tried in Surrey." }], (line) => !line.includes("rare"));
    const picked = await pickWeek(EDITIONS, llm);
    expect(picked!.week.stories[0]!.why).toBe("Four men will be tried in Surrey.");
    const drafts = asked.filter((a) => a.step === "week-lines");
    expect(drafts).toHaveLength(2);
    expect(drafts[0]!.content).toContain("Four men will be tried in Surrey next year.");
    expect(drafts[1]!.content).toContain("What was wrong: not in it");
  });
});

describe("searching past stories", () => {
  const entries = searchEntries(EDITIONS);
  const found = (q: string) => searchStories(entries, q).map((e) => e.slug);
  it("needs every word, ranks headlines over the text, and reads the whole article", () => {
    expect(found("nijjar")).toEqual(["nijjar", "old"]);
    expect(found("ninth circuit asylum")).toEqual(["asylum"]);
    expect(found("nijjar mela")).toEqual([]);
  });
  it("forgives small words, plurals and unfinished words", () => {
    expect(found("what is the news about protest in quebec")).toEqual(["old"]);
    expect(found("rulings quebec")).toEqual(["old"]);
    expect(found("asyl")).toEqual(["asylum"]);
    expect(found("US")).toEqual(["nijjar"]);
  });
  it("finds a month, and nothing for an empty search", () => {
    expect(found("november")).toEqual(["old"]);
    expect(found("the")).toEqual([]);
    expect(matchScore({ date: "1984-06-06", headline: "Attack on Sri Darbar Sahib", dek: "", labels: "", words: "" }, "1984")).toBeGreaterThan(0);
  });
});
