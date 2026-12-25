/**
 * topics.json, the ongoing stories readers follow, written into the editions
 * folder. Each is checked for news once per issue.
 *
 * On its own it tries the desk without publishing anything: first on the last
 * week's news, then on stories with their latest developments taken away, to
 * see whether it finds them again:
 *   npx tsx scripts/topics.ts out-dir
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AnthropicJsonLlm, fetchFullArticle, isGoogleNewsLink, resolveGoogleNewsUrl, searchNews, TOPIC_BASES, updateTopics, type Edition, type EditionSummary, type JsonLlm, type NewsItem, type TopicBase, type TopicFile } from "@ask-sikhi/core";
import { holdTopics, topicsInHand, type Draft, type NewDraft } from "./newsroom";
import { readEditions } from "./week";

const links = new Map<string, string>();
const reader = {
  search: (q: string) => searchNews(q),
  fetchText: async (item: NewsItem) => {
    const url = isGoogleNewsLink(item.url) ? await resolveGoogleNewsUrl(item.url) : item.url;
    if (url) links.set(item.id, url);
    return url ? fetchFullArticle(url) : [];
  },
  linkOf: (item: NewsItem) => links.get(item.id) ?? item.url,
};

export async function updateTopicFile(dir: string, llm: JsonLlm, log: (m: string) => void, bases: TopicBase[] = TOPIC_BASES, window?: string, name = "topics.json", maxAge?: number): Promise<TopicFile | null> {
  const editions = (await readEditions(dir)).sort((a, b) => b.date.localeCompare(a.date));
  const today = editions[0]?.date;
  if (!today) return null;
  const old = await readFile(path.join(dir, name), "utf8").then((t) => JSON.parse(t) as TopicFile, () => null);
  const { file, costUsd } = await updateTopics(old, bases, { ...reader, llm, editions, today, window, maxAge, log });
  await writeFile(path.join(dir, name), JSON.stringify(file));
  if (costUsd) log(`The ongoing stories were checked, for $${costUsd.toFixed(4)}.`);
  return file;
}

/** The same check for the live site, where nothing new is printed: changes come back as drafts for the editor. */
export async function draftTopics(dir: string, llm: JsonLlm, waiting: Draft[], log: (m: string) => void): Promise<NewDraft[]> {
  const editions = (await readEditions(dir)).sort((a, b) => b.date.localeCompare(a.date));
  const today = editions[0]?.date;
  if (!today) return [];
  const file = path.join(dir, "topics.json");
  const { published, working } = topicsInHand(await readFile(file, "utf8").then((t) => JSON.parse(t) as TopicFile, () => null), waiting);
  const { file: checked } = await updateTopics(working, TOPIC_BASES, { ...reader, llm, editions, today, log });
  const held = holdTopics(published, working, checked);
  await writeFile(file, JSON.stringify(held.file));
  return held.drafts;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const SITE = "https://sikhe.org/data/editions";
  const out = process.argv[2] ?? "topics-trial";
  await mkdir(out, { recursive: true });
  const index = ((await (await fetch(`${SITE}/index.json`)).json()) as EditionSummary[]).slice(0, 40);
  await writeFile(path.join(out, "index.json"), JSON.stringify(index));
  await Promise.all(index.map(async (e) => writeFile(path.join(out, `${e.date}.json`), JSON.stringify((await (await fetch(`${SITE}/${e.date}.json`)).json()) as Edition))));
  const llm = new AnthropicJsonLlm({});
  const show = (f: TopicFile | null) => f?.topics.forEach((t) => console.log(`TOPIC ${t.name}\n  NOW ${t.now}\n  NEXT ${t.next}\n${t.updates.slice(0, 3).map((u) => `  ${u.date} ${u.text} [${u.sources.map((x) => `${x.outlet} ${x.url}`).join("; ")}] ${u.article?.slug ?? ""}`).join("\n")}`));
  const before: Record<string, Pick<TopicBase, "now" | "next"> & { from: string; window: string }> = {
    pannun: { from: "2026-11", window: "when:40d", now: "Nikhil Gupta has pleaded guilty and awaits sentencing in New York. Vikash Yadav, the former Indian intelligence officer accused of directing the plot, is charged but not in US custody. India denies any involvement.", next: "Gupta's sentencing." },
    "bill-21": { from: "2026-11", window: "when:40d", now: "Quebec's law bars teachers, police officers and judges from wearing religious symbols, including the dastaar, at work. Canada's Supreme Court has heard a challenge and is yet to rule.", next: "The Supreme Court's ruling. No date is set." },
    nijjar: { from: "2026-07", window: "after:2026-07-01 before:2026-10-05", now: "Four men are in custody in Canada, charged with first-degree murder. India denies any role, and no court has ruled on who was behind the killing.", next: "Pre-trial hearings continue. No trial date is set." },
  };
  // Each on its own and at the same time, its lines printed together.
  const trial = async (title: string, bases: TopicBase[], window: string, name: string, maxAge?: number) => {
    const lines: string[] = [];
    const file = await updateTopicFile(out, llm, (m) => lines.push(m), bases, window, name, maxAge);
    console.log(`=== ${title}\n${lines.join("\n")}`);
    show(file);
  };
  await Promise.all([
    trial("THE LAST WEEK'S NEWS", TOPIC_BASES, "when:7d", "topics.json"),
    ...TOPIC_BASES.filter((t) => before[t.id]).map((t) => {
      const { from, window, ...account } = before[t.id]!;
      return trial(`${t.id} WITHOUT ${from} AND AFTER`, [{ ...t, ...account, updates: t.updates.filter((u) => u.date < from) }], window, `topics-${t.id}.json`, 200);
    }),
  ]);
}
