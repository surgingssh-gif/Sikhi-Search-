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

export async function updateTopicFile(dir: string, llm: JsonLlm, log: (m: string) => void, bases: TopicBase[] = TOPIC_BASES, window?: string, name = "topics.json"): Promise<TopicFile | null> {
  const editions = (await readEditions(dir)).sort((a, b) => b.date.localeCompare(a.date));
  const today = editions[0]?.date;
  if (!today) return null;
  const old = await readFile(path.join(dir, name), "utf8").then((t) => JSON.parse(t) as TopicFile, () => null);
  const { file, costUsd } = await updateTopics(old, bases, { ...reader, llm, editions, today, window, log });
  await writeFile(path.join(dir, name), JSON.stringify(file));
  if (costUsd) log(`The ongoing stories were checked, for $${costUsd.toFixed(4)}.`);
  return file;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const SITE = "https://surgingssh-gif.github.io/Sikhi-Search-/data/editions";
  const out = process.argv[2] ?? "topics-trial";
  await mkdir(out, { recursive: true });
  const index = ((await (await fetch(`${SITE}/index.json`)).json()) as EditionSummary[]).slice(0, 40);
  await writeFile(path.join(out, "index.json"), JSON.stringify(index));
  await Promise.all(index.map(async (e) => writeFile(path.join(out, `${e.date}.json`), JSON.stringify((await (await fetch(`${SITE}/${e.date}.json`)).json()) as Edition))));
  const llm = new AnthropicJsonLlm({});
  const show = (f: TopicFile | null) => f?.topics.forEach((t) => console.log(`TOPIC ${t.name}\n  NOW ${t.now}\n  NEXT ${t.next}\n${t.updates.slice(0, 3).map((u) => `  ${u.date} ${u.text} [${u.sources.map((x) => `${x.outlet} ${x.url}`).join("; ")}] ${u.article?.slug ?? ""}`).join("\n")}`));
  console.log("=== THE LAST WEEK'S NEWS");
  show(await updateTopicFile(out, llm, console.log, TOPIC_BASES, "when:7d"));
  console.log("=== WITHOUT WHAT HAS HAPPENED SINCE NOVEMBER");
  const before: Record<string, Pick<TopicBase, "now" | "next">> = {
    pannun: { now: "Nikhil Gupta has pleaded guilty and awaits sentencing in New York. Vikash Yadav, the former Indian intelligence officer accused of directing the plot, is charged but not in US custody. India denies any involvement.", next: "Gupta's sentencing." },
    "bill-21": { now: "Quebec's law bars teachers, police officers and judges from wearing religious symbols, including the dastaar, at work. Canada's Supreme Court has heard a challenge and is yet to rule.", next: "The Supreme Court's ruling. No date is set." },
  };
  const cut = TOPIC_BASES.filter((t) => before[t.id]).map((t) => ({ ...t, ...before[t.id], updates: t.updates.filter((u) => u.date < "2026-11") }));
  show(await updateTopicFile(out, llm, console.log, cut, "when:40d", "topics-replay.json"));
}
