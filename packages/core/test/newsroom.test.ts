import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { draftFields, withFields } from "../../../apps/sikhe/src/lib/drafts";
import { decided, draftsOf, holdTopics, Newsroom, publishApproved, topicsInHand, weekDue, type Draft } from "../../../scripts/newsroom";
import type { Edition, TopicBase, TopicFile } from "../src";

const article = (slug: string) => ({ slug, headline: slug, dek: "", kicker: "Rights", paragraphs: [{ text: "One.", sources: [] }, { text: "Two.", sources: [], subhead: "Why" }], keyPoints: ["A"], pullQuote: null, place: "Ahmedabad", sources: [{ id: slug }], tone: "hard", readMinutes: 2 });
const brief = (id: string) => ({ kicker: "Seva", headline: `Brief ${id}`, text: "Text.", source: { id } });
let nextId = 1;
const draft = (kind: Draft["kind"], date: string, slug: string, position: number, payload: unknown, status: Draft["status"] = "approved"): Draft => ({ id: nextId++, kind, date, slug, position, payload, status });

describe("publishing what was approved", () => {
  let dir = "";
  const json = async (f: string) => JSON.parse(await readFile(path.join(dir, f), "utf8"));
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "newsroom-"));
    await writeFile(path.join(dir, "index.json"), JSON.stringify([{ date: "2026-12-24", issue: 40, headline: "Old" }]));
  });

  it("prints only approved pieces, in the planned order, and never the editor's notes", async () => {
    const drafts = [draft("article", "2026-12-25", "lead", 0, article("lead")), draft("article", "2026-12-25", "no", 1, article("no"), "rejected"), draft("article", "2026-12-25", "wait", 2, article("wait"), "pending"), draft("article", "2026-12-25", "last", 3, article("last")), draft("brief", "2026-12-25", "b", 0, brief("b"))];
    expect(await publishApproved(dir, drafts)).toEqual(["2026-12-25"]);
    const issue: Edition = await json("2026-12-25.json");
    expect(issue.articles.map((a) => a.slug)).toEqual(["lead", "last"]);
    expect(issue).toMatchObject({ issue: 41, briefs: [{ headline: "Brief b" }] });
    expect(issue.flags).toBeUndefined();
    expect((await json("index.json")).map((e: { date: string }) => e.date)).toEqual(["2026-12-25", "2026-12-24"]);
    expect((await json("latest.json")).date).toBe("2026-12-25");
    // Approved later: it takes its planned place, and what was added to the others since is kept.
    issue.articles[0]!.photo = null;
    await writeFile(path.join(dir, "2026-12-25.json"), JSON.stringify(issue));
    drafts[2]!.status = "approved";
    await publishApproved(dir, drafts);
    const again: Edition = await json("2026-12-25.json");
    expect(again.articles.map((a) => a.slug)).toEqual(["lead", "wait", "last"]);
    expect(again.articles[0]!.photo).toBeNull();
    expect(await publishApproved(dir, drafts)).toEqual([]);
  });

  it("holds approved briefs until their issue has a story", async () => {
    const drafts = [draft("brief", "2026-12-25", "b", 0, brief("b")), draft("article", "2026-12-25", "s", 0, article("s"), "pending")];
    expect(await publishApproved(dir, drafts)).toEqual([]);
    drafts[1]!.status = "approved";
    expect(await publishApproved(dir, drafts)).toEqual(["2026-12-25"]);
    expect((await json("2026-12-25.json")).briefs).toHaveLength(1);
  });

  it("doesn't bring back a story taken out by hand, and leaves a newer issue on the front page", async () => {
    await publishApproved(dir, [draft("article", "2026-12-26", "new", 0, article("new"))]);
    const late = draft("article", "2026-12-25", "late", 0, article("late"));
    await publishApproved(dir, [late]);
    expect((await json("latest.json")).date).toBe("2026-12-26");
    await writeFile(path.join(dir, "2026-12-25.json"), JSON.stringify({ date: "2026-12-25", issue: 1, articles: [], briefs: [] }));
    expect(await publishApproved(dir, [late])).toEqual([]);
  });
});

describe("publishing with nobody approving", () => {
  let dir = "";
  const json = async (f: string) => JSON.parse(await readFile(path.join(dir, f), "utf8"));
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "newsroom-"));
    await writeFile(path.join(dir, "index.json"), JSON.stringify([{ date: "2026-12-24", issue: 40, headline: "Old" }]));
    await writeFile(path.join(dir, "2026-12-24.json"), JSON.stringify({ date: "2026-12-24", issue: 40, articles: [article("old")], briefs: [] }));
  });
  const made = () => draftsOf({ date: "2026-12-25", articles: [article("good"), article("bad")], briefs: [brief("b")], held: { bad: "It names a child." } } as unknown as Edition).map((d) => draft(d.kind, "2026-12-25", d.slug, d.position ?? 0, d.payload, "pending"));

  it("prints what passed, keeps back what the editor held, and prints that once an administrator says so", async () => {
    const drafts = made();
    await publishApproved(dir, decided(drafts));
    const issue = await json("2026-12-25.json");
    expect(issue.articles.map((a: { slug: string }) => a.slug)).toEqual(["good"]);
    expect(issue.briefs).toHaveLength(1);
    drafts[1]!.status = "approved";
    await publishApproved(dir, decided(drafts));
    const text = await readFile(path.join(dir, "2026-12-25.json"), "utf8");
    expect(JSON.parse(text).articles).toHaveLength(2);
    expect(text).not.toContain("names a child");
  });
  it("takes a printed story down, everywhere, and puts it back if asked", async () => {
    const drafts = made();
    await publishApproved(dir, decided(drafts));
    await writeFile(path.join(dir, "week.json"), JSON.stringify({ stories: [{ date: "2026-12-25", slug: "good" }, { date: "2026-12-24", slug: "old" }], briefing: null }));
    drafts[0]!.status = "rejected";
    expect(await publishApproved(dir, decided(drafts))).toEqual(["2026-12-25"]);
    // It was the only story, so the issue goes and the one before is the latest again.
    expect((await json("index.json")).map((e: { date: string }) => e.date)).toEqual(["2026-12-24"]);
    expect((await json("latest.json")).date).toBe("2026-12-24");
    expect((await json("week.json")).stories).toEqual([{ date: "2026-12-24", slug: "old" }]);
    expect(await publishApproved(dir, decided(drafts))).toEqual([]);
    drafts[0]!.status = "approved";
    await publishApproved(dir, decided(drafts));
    expect((await json("latest.json")).date).toBe("2026-12-25");
  });
});

describe("ongoing stories", () => {
  const topic = (now: string, changed: string, seen: string[] = []) => ({ id: "nijjar", name: "Nijjar", now, next: "", updates: [], changed, checked: "2026-12-24", seen });
  const bases = [{ ...topic("Old", "2026-01-01"), searches: [], match: /x/ }] as unknown as TopicBase[];
  const file = (t: object): TopicFile => ({ topics: [t] }) as TopicFile;
  it("keeps the approved words on the site and drafts the change", () => {
    const { published, working } = topicsInHand(file(topic("Old", "2026-01-01", ["a"])), [], bases);
    const { file: held, drafts } = holdTopics(published, working, file({ ...topic("New", "2026-12-25", ["b", "a"]), checked: "2026-12-25" }));
    expect(held.topics[0]).toMatchObject({ now: "Old", checked: "2026-12-25", seen: ["b", "a"] });
    expect(drafts).toMatchObject([{ kind: "topic", slug: "nijjar", payload: { now: "New" } }]);
  });
  it("builds on an update still waiting, without drafting it again", () => {
    const waiting = draft("topic", "2026-12-25", "nijjar", 0, topic("New", "2026-12-25", ["b"]), "pending");
    const { published, working } = topicsInHand(file(topic("Old", "2026-01-01", ["a"])), [waiting], bases);
    expect(working.topics[0]!.now).toBe("New");
    expect(holdTopics(published, working, working).drafts).toEqual([]);
    expect(holdTopics(published, working, working).file.topics[0]!.now).toBe("Old");
  });
});

describe("the weekly briefing", () => {
  it("is written once for each issue", () => {
    expect(weekDue({ days: [], drafts: [] }, undefined)).toBe(false);
    expect(weekDue({ days: [], drafts: [draft("week", "2026-12-24", "week", 0, {})] }, "2026-12-25")).toBe(true);
    expect(weekDue({ days: [], drafts: [draft("week", "2026-12-25", "week", 0, {})] }, "2026-12-25")).toBe(false);
  });
});

describe("the build's side", () => {
  it("doesn't work without a key, and never repeats a draft in an error", async () => {
    expect(Newsroom.fromEnv({ EXPO_PUBLIC_SUPABASE_URL: "https://x.supabase.co", EXPO_PUBLIC_SUPABASE_ANON_KEY: "a" })).toBeNull();
    const room = new Newsroom("https://x.supabase.co", "a", "k", async () => new Response("SECRET DRAFT", { status: 401 }));
    await expect(room.read()).rejects.toThrow(/^the newsroom answered 401 \(is NEWSROOM_KEY the latest key\?\)$/);
  });
  it("makes one draft of each piece, with its notes, and no two with one name", () => {
    const edition = { date: "2026-12-25", articles: [article("a")], briefs: [brief("x"), { ...brief("y"), headline: "Brief x" }], flags: { a: ["Look"] } } as unknown as Edition;
    expect(draftsOf(edition).map((d) => [d.kind, d.slug, d.flags])).toEqual([["article", "a", ["Look"]], ["brief", "brief-x", undefined], ["brief", "brief-x-2", undefined]]);
  });
});

describe("editing a draft", () => {
  it("changes only the words edited, and takes out an emptied paragraph", () => {
    const a = article("a");
    const fields = draftFields({ kind: "article", payload: a }).map((f) => (f.label === "Paragraph 1" ? { ...f, text: " " } : f.label === "Headline" ? { ...f, text: "Better" } : f));
    expect(withFields(a, fields)).toEqual({ ...a, headline: "Better", paragraphs: [{ text: "Two.", sources: [], subhead: "Why" }] });
    expect(withFields(a, draftFields({ kind: "article", payload: a })).paragraphs[1]).toEqual(a.paragraphs[1]);
  });
});
