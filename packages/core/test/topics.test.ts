import { describe, expect, it } from "vitest";
import { baseTopic, checkTopic, currentTopics, TOPIC_BASES, topicDay, topicOf, updateTopics, type Edition, type JsonLlm, type NewsItem, type TopicBase } from "../src/index";

const BASE: TopicBase = { id: "case", name: "The Surrey case", now: "Four men are charged.", next: "No trial date is set.", updates: [{ date: "2024-05", text: "Four men are charged.", sources: [{ outlet: "CBC", title: "Charged", url: "https://cbc.example/1" }] }], changed: "2026-12-01T12:00:00.000Z", checked: "2026-12-01", searches: ["Surrey case"], match: /surrey/i };
const item = (id: string, source: string, title = "Trial date set in Surrey case") => ({ id, source, title, url: `https://example.com/${id}`, publishedAt: "2026-12-22T10:00:00Z" }) as NewsItem;
const REPORT = `A judge in New Westminster set the trial of the four men for March 1, 2027. ${"The hearing on Monday, December 21, lasted an hour and lawyers for both sides agreed on the date. ".repeat(8)}`;
const update = (over = {}) => ({ date: "2026-12-21", text: "A judge sets the trial for March 1, 2027.", sources: ["a"], article: null, ...over });

function desk({ items = [item("a", "CBC")], updates = [update()], problems = [[]] as string[][], text = REPORT, now = "The trial of the four men is set for March 1, 2027." } = {}) {
  const steps: string[] = [];
  const checks = [...problems];
  const llm = {
    completeJson: async (req: { step: string }) => {
      steps.push(req.step);
      const data = req.step === "topic-triage" ? { reports: items.map((i) => i.id) } : req.step === "topic-desk" ? { updates, now, next: "The trial begins on March 1, 2027." } : { statements: [{ statement: "The trial", evidence: "In the report.", verdict: "supported" }, ...(checks.length > 1 ? checks.shift()! : checks[0]!).map((evidence) => ({ statement: "The date", evidence, verdict: "unsupported" }))] };
      return { data, usage: { costUsd: 0.01 } };
    },
  } as unknown as JsonLlm;
  const options = { llm, search: async () => items, fetchText: async () => [text], editions: [] as Edition[], today: "2026-12-23", now: () => new Date("2026-12-23T10:00:00Z") };
  return { steps, options, run: () => checkTopic({ ...baseTopic(BASE), seen: [] }, BASE, options) };
}

describe("the topic desk", () => {
  it("adds a checked development, newest first, with its source", async () => {
    const { topic, costUsd } = await desk().run();
    expect(topic.updates.map((u) => u.date)).toEqual(["2026-12-21", "2024-05"]);
    expect(topic.updates[0]!.sources).toEqual([{ outlet: "CBC", title: "Trial date set in Surrey case", url: "https://example.com/a" }]);
    expect(topic).toMatchObject({ now: "The trial of the four men is set for March 1, 2027.", changed: "2026-12-23T10:00:00.000Z", checked: "2026-12-23", seen: ["a"] });
    expect(costUsd).toBeCloseTo(0.03);
  });

  it("changes nothing when there is nothing new, and doesn't read the same report twice", async () => {
    const d = desk({ updates: [] });
    const { topic } = await d.run();
    expect(topic).toMatchObject({ now: BASE.now, changed: BASE.changed, checked: "2026-12-23", seen: ["a"] });
    d.steps.length = 0;
    expect((await checkTopic(topic, BASE, d.options)).costUsd).toBe(0);
    expect(d.steps).toEqual([]);
  });

  it("leaves the topic as it was when the checker keeps finding a problem, and tries again next time", async () => {
    const { topic } = await desk({ problems: [["The report doesn't say that."]] }).run();
    expect(topic).toMatchObject({ now: BASE.now, updates: BASE.updates, seen: [] });
    const fixed = await desk({ problems: [["Wrong day."], []] }).run();
    expect(fixed.topic.updates).toHaveLength(2);
  });

  it("refuses numbers no report has, days still to come or long past and a single unknown outlet", async () => {
    for (const d of [desk({ updates: [update({ text: "A judge sets the trial for 47 days in 2031." })] }), desk({ updates: [update({ date: "2027-03-01" })] }), desk({ updates: [update({ date: "2019-12-12" })] }), desk({ updates: [update({ date: "2026-10" })] }), desk({ items: [item("a", "Some Blog")] })]) {
      expect((await d.run()).topic.updates).toEqual(BASE.updates);
      expect(d.steps).not.toContain("topic-check");
    }
  });

  it("never reads outlets that speak for the Indian government", async () => {
    const d = desk({ items: [item("a", "ANI News"), item("b", "DD News")] });
    expect((await d.run()).topic.updates).toEqual(BASE.updates);
    expect(d.steps).toEqual([]);
  });

  it("checks once per issue, and a background corrected by hand replaces the desk's", async () => {
    const d = desk();
    const first = await updateTopics(null, [BASE], d.options);
    d.steps.length = 0;
    expect((await updateTopics(first.file, [BASE], d.options)).file).toEqual(first.file);
    expect(d.steps).toEqual([]);
    expect(currentTopics(first.file, [{ ...BASE, now: "Corrected.", changed: "2026-12-24T12:00:00.000Z" }])[0]).toMatchObject({ now: "Corrected.", seen: ["a"] });
  });
});

describe("the topics", () => {
  it("have a source or a story for every line, newest first", () => {
    for (const t of TOPIC_BASES) {
      for (const u of t.updates) expect(u.sources.length || u.article, `${t.id} ${u.date}`).toBeTruthy();
      expect(t.updates.map((u) => u.date.slice(0, 7))).toEqual(t.updates.map((u) => u.date.slice(0, 7)).sort().reverse());
    }
  });
  it("know their articles, and dates read as precisely as they are known", () => {
    expect(topicOf({ headline: "Tytler 1984 Trial Adjourned", dek: "" })?.id).toBe("1984");
    expect(topicOf({ headline: "FBI Names Vikash Yadav", dek: "He is also linked to the killing of Hardeep Singh Nijjar." })?.id).toBe("pannun");
    expect(topicOf({ headline: "School Opens in Leicester", dek: "" })).toBeNull();
    expect([topicDay("2023-06-18"), topicDay("2024-05"), topicDay("2019")]).toEqual(["June 18, 2023", "May 2024", "2019"]);
  });
});
