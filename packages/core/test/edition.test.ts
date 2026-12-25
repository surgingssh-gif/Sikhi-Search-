import { describe, expect, it } from "vitest";
import { alternate, relatedReports, editionCandidates, editionDate, headlineProblems, paragraphProblems, writeEdition, type NewsItem } from "../src";
import { fakeLlm } from "./fakes";

const source =
  "Three Sikh volunteers from the Gurdwara Sahib served 1,200 free meals on Sunday. \"We do this because seva is at the heart of our faith,\" said Harjit Kaur, the committee's secretary, adding that the langar would run every weekend through the winter.";

describe("paragraphProblems", () => {
  it("passes a paragraph that keeps to its source", () => {
    expect(paragraphProblems(`Volunteers served 1,200 meals. "We do this because seva is at the heart of our faith," Harjit Kaur said.`, [source])).toEqual([]);
    // A small number may be written as digits when the source spells it out.
    expect(paragraphProblems("The 3 volunteers came from the gurdwara.", [source])).toEqual([]);
  });
  it("flags numbers that aren't in the source", () => {
    expect(paragraphProblems("Volunteers served 5,000 meals.", [source])[0]).toMatch(/5,000/);
    expect(paragraphProblems("Volunteers served 200 meals.", [source])[0]).toMatch(/200/);
  });
  it("doesn't take the words between two quoted names for a quotation", () => {
    expect(paragraphProblems(`Harjit "Harry" Kaur thanked everyone who had come to help, and "Bobby" too.`, ["Harjit Harry Kaur and Bobby"])).toEqual([]);
  });
  it("flags quotations that aren't word for word", () => {
    expect(paragraphProblems(`"Seva is the heart of everything we believe," she said.`, [source])[0]).toMatch(/quotation/);
  });
  it("flags long runs copied without quotation marks", () => {
    expect(paragraphProblems("On Sunday, said Harjit Kaur, the committee's secretary, adding that the langar would run every weekend through the winter.", [source]).join(" ")).toMatch(/copies/);
    // A short shared phrase is fine.
    expect(paragraphProblems("Harjit Kaur said the langar would run every weekend until spring.", [source])).toEqual([]);
  });
  it("counts only the publisher's words as copying", () => {
    const ours = "Harjit Kaur, the committee secretary, said the gurdwara's volunteers would keep the langar running every weekend through the winter.";
    expect(paragraphProblems(ours, [source, ours], [source])).toEqual([]);
  });
  it("needs a source", () => {
    expect(paragraphProblems("Something happened.", [])).toEqual(["it cites no source"]);
  });
});

describe("alternate", () => {
  it("alternates good and hard news after the cover, starting with the opposite", () => {
    const f = (id: string, tone: "good" | "hard") => ({ id, tone });
    const order = alternate([f("h1", "hard"), f("h2", "hard"), f("g1", "good"), f("g2", "good")], "hard").map((x) => x.id);
    expect(order).toEqual(["g1", "h1", "g2", "h2"]);
    expect(alternate([f("h1", "hard"), f("h2", "hard"), f("g1", "good")], "good").map((x) => x.id)).toEqual(["h1", "g1", "h2"]);
  });
});

describe("editionDate", () => {
  it("uses the date in New York", () => {
    expect(editionDate(new Date("2026-11-12T03:00:00Z"))).toBe("2026-11-11");
  });
});

const now = Date.parse("2026-11-11T12:00:00Z");
const item = (id: string, title: string, extra: Partial<NewsItem> = {}): NewsItem => ({
  id,
  title,
  url: `https://example.org/${id}`,
  source: "Example News",
  feedId: "x",
  language: "en",
  publishedAt: "2026-11-11T08:00:00Z",
  snippet: "",
  categories: ["panth"],
  image: null,
  place: null,
  interest: 3,
  tone: "uplifting",
  kind: "seva",
  appeal: 3,
  beat: null,
  summary: null,
  event: null,
  america: true,
  relevance: 3,
  rated: "model",
  ...extra,
});

describe("writeEdition, one story per event", () => {
  const items = [
    item("g1", "Gurpurab marked in Amritsar for Guru Nanak's 557th birth anniversary", { kind: "celebration" }),
    item("g2", "Long Island Sikhs mark Guru Nanak's 557th birth anniversary", { kind: "celebration" }),
    item("h", "Court hears case of Sikh activist", { kind: null, tone: "neutral", beat: "justice" }),
    item("s", "Sikh student wins scholarship", { kind: "youth" }),
    item("k", "Langar hall opens in Leicester", { kind: "seva" }),
  ];
  const long = "The court heard the case on Tuesday, and the activist's lawyer said the hearing would continue next month. ".repeat(130);
  it("merges two pieces about one occasion, and expands an article that comes in short", async () => {
    let calls = 0;
    const { llm } = fakeLlm({
      "edition-plan": [{ cover: { storyIds: ["h"] }, features: [{ storyIds: ["g1"] }, { storyIds: ["g2"] }], briefs: [] }],
      "edition-article": (req) => {
        const text = String(req.context);
        const para = (t: string) => ({ text: t, sources: ["S1"], subhead: null });
        const base = { event: "", place: null, documents: [], kicker: "Justice", banner: "A Hearing", keyPoints: [], dek: "The case continues.", pullQuote: null };
        if (text.includes("activist")) {
          calls++;
          // First short, then the expanded version.
          return calls === 1
            ? { ...base, headline: "A hearing", paragraphs: [para("The court heard the case on Tuesday."), para("The hearing would continue next month.")] }
            : { ...base, headline: "A hearing", paragraphs: Array.from({ length: 12 }, () => para("On Tuesday the activist's case came before the court, and his lawyer expects more next month.")) };
        }
        const headline = text.includes("557th") ? "Gurpurab around the world" : text.includes("scholarship") ? "A scholarship" : "A langar hall";
        return { ...base, kicker: "Celebration", headline, paragraphs: [para("Sikhs marked the day."), para("Prayers were held.")] };
      },
      "edition-briefs": [{ briefs: [] }],
    });
    const log: string[] = [];
    const day = ["Sikhs marked the day. Prayers were held. ".repeat(8)];
    const texts: Record<string, string[]> = { h: [long], g1: day, g2: day, s: day, k: day };
    const edition = await writeEdition({ llm, items, fetchText: async (i) => texts[i.id] ?? [], date: "2026-11-11", issue: 1, shortest: 0, now: () => now, log: (m) => log.push(m) });
    const gurpurab = edition.articles.filter((a) => a.headline.startsWith("Gurpurab"));
    expect(gurpurab).toHaveLength(1);
    expect(gurpurab[0]!.sources.map((x) => x.id).sort()).toEqual(["g1", "g2"]);
    expect(log.some((m) => m.startsWith("Merged"))).toBe(true);
    // Still short after the first rewrite, so it was asked once more.
    expect(calls).toBe(3);
    // The freed slot went to a story about something else.
    expect(edition.articles.map((a) => a.headline)).toContain("A scholarship");
    expect(edition.articles.find((a) => a.headline === "A hearing")!.paragraphs.length).toBe(12);
  });
});

describe("writeEdition", () => {
  const items = [
    item("a", "Gurdwara volunteers serve 1,200 meals"),
    item("b", "Court hears case of Sikh activist", { kind: null, tone: "neutral", beat: "justice" }),
    item("c", "Sikh student wins scholarship", { kind: "youth" }),
    item("d", "Nagar kirtan draws thousands", { kind: "celebration" }),
    item("e", "Gurdwara reopens after restoration", { kind: "heritage" }),
    item("f", "Sikh councillor sworn in", { kind: "achievement", snippet: "A Sikh councillor was sworn in on Monday." }),
  ];
  const texts: Record<string, string[]> = { a: [source], b: ["The court heard the case on Tuesday. The activist's lawyer said the hearing would continue next month, and that the family had waited years for it. Supporters gathered outside the courthouse in the morning."] };

  it("writes the planned pieces, drops what fails the checks twice, and keeps the sources", async () => {
    const { llm, calls } = fakeLlm({
      "edition-plan": [{ cover: { storyIds: ["a"] }, features: [{ storyIds: ["b"] }, { storyIds: ["c"] }], briefs: [{ storyId: "f" }] }],
      "edition-article": (req) => {
        const text = String(req.context);
        if (text.includes("1,200")) {
          return {
            event: "", place: null, documents: [], 
            kicker: "Seva",
            headline: "A winter of langar",
            banner: "Langar Feeds 1,200; Volunteers Plan More",
            keyPoints: [
              { text: "Volunteers served 1,200 free meals on Sunday.", sources: ["S1"] },
              // Made up: left out.
              { text: "They will serve 10,000 more by spring.", sources: ["S1"] },
            ],
            dek: "Volunteers at one gurdwara are feeding their neighbours every weekend.",
            paragraphs: [
              { text: "Volunteers at the gurdwara served 1,200 free meals on Sunday.", sources: ["S1"], subhead: null },
              { text: `"We do this because seva is at the heart of our faith," said Harjit Kaur.`, sources: ["S1"], subhead: "Why they serve" },
              // Made up, twice: dropped.
              { text: "They plan to serve 10,000 more by spring.", sources: ["S1"], subhead: null },
            ],
            pullQuote: "Volunteers at the gurdwara served 1,200 free meals on Sunday.",
          };
        }
        return {
          event: "", place: null, documents: [], 
          kicker: "Justice",
          headline: "A hearing at last",
          banner: "Activist's Case Heard; Hearing Continues",
          keyPoints: [],
          dek: "The case continues next month.",
          paragraphs: [
            { text: "The court heard the activist's case on Tuesday.", sources: ["S1"], subhead: null },
            { text: "His lawyer said the hearing continues next month.", sources: ["S1"], subhead: null },
          ],
          pullQuote: null,
        };
      },
      "edition-briefs": [{ briefs: [{ id: "f", kicker: "Achievement", headline: "A councillor sworn in", text: "A Sikh councillor was sworn in on Monday." }] }],
    });
    const edition = await writeEdition({ llm, items, fetchText: async (i) => texts[i.id] ?? [], date: "2026-11-11", issue: 3, shortest: 0, now: () => now });
    expect(edition.issue).toBe(3);
    // "c" has only a headline, too little for an article.
    expect(edition.articles.map((a) => a.headline)).toEqual(["A winter of langar", "A hearing at last"]);
    expect(edition.articles[0]!.keyPoints).toEqual(["Volunteers served 1,200 free meals on Sunday."]);
    const cover = edition.articles[0]!;
    expect(cover.paragraphs).toHaveLength(2);
    expect(cover.paragraphs[0]!.sources).toEqual(["a"]);
    expect(cover.paragraphs[1]!.subhead).toBe("Why they serve");
    expect(cover.banner).toBe("Langar Feeds 1,200; Volunteers Plan More");
    expect(cover.sources[0]).toMatchObject({ id: "a", url: "https://example.org/a" });
    expect(cover.tone).toBe("good");
    expect(edition.articles[1]!.tone).toBe("hard");
    expect(cover.pullQuote).toMatch(/1,200/);
    expect(edition.briefs).toHaveLength(1);
    // The cover story was rewritten once after failing the check.
    expect(calls.filter((c) => c.step === "edition-article" && c.messages.length === 3)).toHaveLength(1);
  });
});

describe("briefs", () => {
  it("leaves out one that only says the report has no details", async () => {
    const items = [item("a", "Gurdwara opens"), item("f", "Sikh councillor sworn in", { snippet: "A Sikh councillor was sworn in on Monday." }), item("g", "Teen jailed", { snippet: "A teenager was jailed in the UK." }), item("y", "Kirtan class starts", { interest: 1 }), item("z", "Library opens", { interest: 1 })];
    const { llm } = fakeLlm({
      "edition-plan": [{ cover: { storyIds: ["a"] }, features: [], briefs: [{ storyId: "f" }, { storyId: "g" }] }],
      "edition-article": () => ({ event: "", place: null, documents: [], kicker: "Seva", headline: "A gurdwara opens", banner: "Opens", keyPoints: [], dek: "It opened.", pullQuote: null, paragraphs: [{ text: "It opened.", sources: ["S1"], subhead: null }, { text: "Prayers were held.", sources: ["S1"], subhead: null }] }),
      "edition-briefs": () => ({ briefs: [{ id: "f", kicker: "Achievement", headline: "A councillor sworn in", text: "The councillor took office on Monday." }, { id: "g", kicker: "Justice", headline: "Teenager jailed in UK", text: "A teenager has been jailed. The report gives no further details of the case." }] }),
    });
    const edition = await writeEdition({ llm, items, fetchText: async (i) => (i.id === "a" ? ["It opened. Prayers were held. ".repeat(12)] : []), date: "2026-11-11", issue: 1, shortest: 0, now: () => now });
    expect(edition.briefs.map((b) => b.headline)).toEqual(["A councillor sworn in"]);
  });
});

describe("relatedReports", () => {
  it("finds other outlets' reports of the same event by its names and places, and leaves out look-alikes", () => {
    const seed = item("s", "Three youths charged after Sikh man's turban torn off on Barrie bus", { snippet: "Police in Barrie, Ontario charged three teens after beer was poured on him on a Barrie Transit bus." });
    const same = item("t", "Barrie police charge teens over turban attack on Sikh man", { snippet: "The man was on a Barrie Transit bus in Ontario when beer was poured on him." });
    const other = item("u", "Man arrested for hate crime attack on Sikh driver in Texas", { snippet: "Police charged a man after a turban attack." });
    const slug = item("v", "Teens in court", { event: "barrie-bus-turban" });
    const found = relatedReports([{ ...seed, event: "barrie-bus-turban" }], [seed, same, other, slug], new Set());
    expect(found.map((i) => i.id)).toEqual(["v", "t"]);
  });
});

describe("writeEdition, nothing repeated from recent issues", () => {
  const items = [
    item("p0", "Nikhil Gupta sentenced in Pannun plot", { kind: null, tone: "neutral", beat: "justice", event: "gupta-sentencing" }),
    item("p1", "Reactions to Nikhil Gupta's sentence in the Pannun plot", { kind: null, tone: "neutral", beat: "justice", event: "gupta-sentencing" }),
    item("s", "Sikh student wins scholarship", { kind: "youth" }),
    item("k", "Langar hall opens in Leicester", { kind: "seva" }),
    item("b", "Bhangra team wins national title", { kind: "achievement" }),
    item("v", "Vaisakhi parade route announced in Surrey", { kind: "celebration" }),
  ];
  const yesterday = {
    date: "2026-11-10",
    issue: 1,
    generatedAt: "",
    costUsd: 0,
    briefs: [],
    articles: [
      {
        slug: "gupta",
        kicker: "Justice",
        headline: "Nikhil Gupta sentenced in Pannun plot",
        dek: "",
        paragraphs: [],
        pullQuote: null,
        tone: "hard" as const,
        readMinutes: 3,
        sources: [{ id: "p0", outlet: "Example News", title: "Nikhil Gupta sentenced in Pannun plot", url: "", publishedAt: null }],
      },
    ],
  };
  it("never leads with an event the last issues ran, and never reuses their reports", async () => {
    const { llm, calls } = fakeLlm({
      "edition-plan": [{ cover: { storyIds: ["p1"] }, features: [{ storyIds: ["s"] }, { storyIds: ["k"] }], briefs: [] }],
      "edition-article": (req) => {
        const text = String(req.context);
        const headline = text.includes("Gupta") ? "Gupta" : text.includes("scholarship") ? "A scholarship" : text.includes("Langar") ? "A langar hall" : text.includes("Bhangra") ? "Bhangra" : "Vaisakhi";
        const para = (t: string) => ({ text: t, sources: ["S1"], subhead: null });
        return { event: "", place: null, documents: [], kicker: "Seva", banner: "B", keyPoints: [], dek: "D.", pullQuote: null, headline, paragraphs: [para("Sikhs marked the day."), para("Prayers were held.")] };
      },
      "edition-briefs": [{ briefs: [] }],
    });
    const day = ["Sikhs marked the day. Prayers were held. ".repeat(8)];
    const edition = await writeEdition({ llm, items, fetchText: async () => day, date: "2026-11-11", issue: 2, shortest: 0, now: () => now, recent: [yesterday] });
    const plan = String(calls.find((c) => c.step === "edition-plan")!.messages[0]!.content);
    expect(plan).not.toContain("[p0]");
    expect(plan).toContain("(ran recently) [p1]");
    expect(plan).toContain("2026-11-10: Nikhil Gupta sentenced");
    expect(edition.articles[0]!.headline).not.toBe("Gupta");
    expect(edition.articles[0]!.sources.map((s) => s.id)).not.toContain("p1");
    expect(edition.articles.filter((a) => a.headline === "Gupta")).toHaveLength(1);
  });
});

describe("headlineProblems", () => {
  it("accepts a plain headline of one development", () => {
    expect(headlineProblems("National Investigation Agency Visits Site of Amritsar Shop Collapse")).toEqual([]);
    expect(headlineProblems("SGPC Releases Book on Guru Tegh Bahadur Ji")).toEqual([]);
  });
  it("flags semicolons, length and strings of acronyms", () => {
    expect(headlineProblems("Amritsar Shop Collapse Raises Blast Fears; NIA Visits Site as Two Brothers Detained")).toEqual(["13 words, more than 12", "a semicolon"]);
    expect(headlineProblems("One two three four five six seven eight nine ten eleven twelve thirteen")).toEqual(["13 words, more than 12"]);
    expect(headlineProblems("BSP and SAD Form Alliance in Punjab")).toEqual(["unfamiliar acronyms (BSP, SAD)"]);
    expect(headlineProblems("Sikhs Win Again!")).toEqual(["an exclamation or question mark"]);
  });
});

describe("editionCandidates", () => {
  it("puts stories squarely about Sikhs ahead of local news that only happens in Punjab", () => {
    const collapse = item("c", "Amritsar shop collapse: two brothers detained", { relevance: 0, appeal: 3, interest: 1, beat: "punjab", kind: null, publishedAt: new Date(now).toISOString() });
    const akal = item("a", "Akal Takht summons Punjab minister", { relevance: 3, appeal: 2, interest: 2, beat: "punjab", kind: null, publishedAt: new Date(now).toISOString() });
    const loose = item("l", "Punjab budget debated", { relevance: 1, appeal: 2, interest: 1, beat: "punjab", kind: null, publishedAt: new Date(now).toISOString() });
    expect(editionCandidates([collapse, loose, akal], now).map((i) => i.id)).toEqual(["a", "l"]);
  });
});
