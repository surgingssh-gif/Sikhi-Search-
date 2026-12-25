/**
 * The link between the daily build and the editor's desk (Admin > Stories on
 * the site). The build saves everything the model writes in Supabase first.
 * It then prints whatever passed the checks and the AI editor, and
 * keeps back what didn't, with the reason. Nobody has to approve anything, but
 * an administrator can take a story down, or print one that was held. This
 * code's logs are public, so a held story's words never go into them.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { currentTopics, TOPIC_BASES, type Edition, type EditionArticle, type EditionBrief, type EditionSummary, type TopicBase, type TopicFile, type Week } from "@ask-sikhi/core";

export interface Draft {
  id: number;
  kind: "article" | "brief" | "week" | "topic";
  date: string;
  slug: string;
  position: number;
  payload: unknown;
  status: "pending" | "approved" | "rejected";
}
export type NewDraft = Pick<Draft, "kind" | "slug" | "payload"> & { position?: number; flags?: string[] };

export interface NewsroomState {
  /** Days whose issue has been written. */
  days: string[];
  drafts: Draft[];
}

export class Newsroom {
  constructor(
    private url: string,
    private anonKey: string,
    private key: string,
    private fetchImpl: typeof globalThis.fetch = globalThis.fetch,
  ) {}

  /** The newsroom, or null when the build has no key for it. */
  static fromEnv(env: Record<string, string | undefined> = process.env): Newsroom | null {
    const { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_ANON_KEY: anon, NEWSROOM_KEY: key } = env;
    return url && anon && key?.trim() ? new Newsroom(url, anon, key.trim()) : null;
  }

  private async call<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const res = await this.fetchImpl(`${this.url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: this.anonKey, "content-type": "application/json" },
      body: JSON.stringify({ p_key: this.key, ...args }),
      signal: AbortSignal.timeout(30_000),
    });
    // Only the status: an answer could quote a draft, and this log is public.
    if (!res.ok) throw new Error(`the newsroom answered ${res.status}${res.status === 401 || res.status === 403 ? " (is NEWSROOM_KEY the latest key?)" : ""}`);
    return (await res.json()) as T;
  }

  read = () => this.call<NewsroomState>("newsroom_read", {});
  save = (date: string, drafts: NewDraft[], run?: { cost: number; log: string; again: boolean }) => this.call<number>("newsroom_save", { p_date: date, p_drafts: drafts, p_run: run ?? null });
}

const slugOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "brief";

/** An issue as separate drafts, so each piece is approved on its own. */
export function draftsOf(edition: Edition): NewDraft[] {
  const seen = new Map<string, number>();
  return [
    ...edition.articles.map((a, n): NewDraft => ({ kind: "article", slug: a.slug, position: n, payload: edition.held?.[a.slug] ? { ...a, hold: edition.held[a.slug] } : a, flags: edition.flags?.[a.slug] ?? [] })),
    ...edition.briefs.map((b, n): NewDraft => {
      const slug = slugOf(b.headline);
      const times = (seen.get(slug) ?? 0) + 1;
      seen.set(slug, times);
      return { kind: "brief", slug: times > 1 ? `${slug}-${times}` : slug, position: n, payload: b };
    }),
  ];
}

/** Drafts as the build treats them: one nobody has decided is approved, unless the editor held it. */
export const decided = (drafts: Draft[]): Draft[] => drafts.map((d) => (d.status === "pending" && !(d.payload as { hold?: string }).hold ? { ...d, status: "approved" } : d));

/** The story as readers get it, without the editor's reason for holding it. */
const printable = (payload: unknown): EditionArticle => {
  const { hold: _, ...article } = payload as EditionArticle & { hold?: string };
  return article;
};

/** Past drafts as issues, whatever was decided, so tomorrow's isn't written about the same events. */
export function draftedIssues(drafts: Draft[]): Edition[] {
  const days = [...new Set(drafts.filter((d) => d.kind === "article" || d.kind === "brief").map((d) => d.date))].sort().reverse();
  return days.map((date) => {
    const of = (kind: Draft["kind"]) => drafts.filter((d) => d.date === date && d.kind === kind).sort((a, b) => a.position - b.position).map((d) => d.payload);
    return { date, issue: 0, generatedAt: "", costUsd: 0, articles: of("article") as EditionArticle[], briefs: of("brief") as EditionBrief[] };
  });
}

const readJson = async <T>(file: string): Promise<T | null> => readFile(file, "utf8").then((t) => JSON.parse(t) as T, () => null);

/**
 * Puts what has been approved into the issues. Each draft goes in once: its
 * number is kept in approved.json, so a story later taken out by hand stays out.
 * One turned down after it was printed is taken down again.
 * Returns the days that changed.
 */
export async function publishApproved(dir: string, drafts: Draft[], log: (m: string) => void = () => {}): Promise<string[]> {
  const doneFile = path.join(dir, "approved.json");
  const done = new Set((await readJson<number[]>(doneFile)) ?? []);
  const fresh = drafts.filter((d) => d.status === "approved" && !done.has(d.id));
  const changed: string[] = [];
  let index = (await readJson<EditionSummary[]>(path.join(dir, "index.json"))) ?? [];

  for (const d of drafts.filter((x) => x.status === "rejected" && done.has(x.id) && (x.kind === "article" || x.kind === "brief"))) {
    done.delete(d.id);
    const file = path.join(dir, `${d.date}.json`);
    const issue = await readJson<Edition>(file);
    if (!issue) continue;
    const before = issue.articles.length + issue.briefs.length;
    if (d.kind === "article") issue.articles = issue.articles.filter((a) => a.slug !== d.slug);
    else issue.briefs = issue.briefs.filter((b) => b.source.id !== (d.payload as EditionBrief).source.id);
    if (issue.articles.length + issue.briefs.length === before) continue;
    await writeFile(file, JSON.stringify(issue));
    const week = await readJson<Week>(path.join(dir, "week.json"));
    if (d.kind === "article" && week) {
      const other = (s: { date: string; slug: string }) => s.date !== d.date || s.slug !== d.slug;
      await writeFile(path.join(dir, "week.json"), JSON.stringify({ ...week, stories: week.stories.filter(other), briefing: week.briefing?.filter(other) ?? null }));
    }
    // An issue with no story left leaves the list of issues.
    index = issue.articles.length ? index.map((e) => (e.date === d.date ? { ...e, headline: issue.articles[0]!.headline } : e)) : index.filter((e) => e.date !== d.date);
    changed.push(d.date);
    log(`${d.date}: a ${d.kind === "article" ? "story" : "brief"} was taken down.`);
  }

  const pieces = fresh.filter((d) => d.kind === "article" || d.kind === "brief");
  for (const date of [...new Set(pieces.map((d) => d.date))].sort()) {
    const file = path.join(dir, `${date}.json`);
    const today = pieces.filter((d) => d.date === date);
    const existing = await readJson<Edition>(file);
    // An issue opens with a story: briefs wait until one has been approved.
    if (!existing && !today.some((d) => d.kind === "article")) continue;
    const issue: Edition = existing ?? { date, issue: Math.max(0, ...index.map((e) => e.issue)) + 1, generatedAt: new Date().toISOString(), articles: [], briefs: [], costUsd: 0 };
    // Drafts keep the order the editor planned, however they were approved; what's printed already goes by the same numbers.
    const place = new Map(drafts.filter((d) => d.date === date).map((d) => [`${d.kind}/${d.kind === "brief" ? (d.payload as EditionBrief).source.id : d.slug}`, d.position]));
    for (const d of today) {
      if (d.kind === "article") {
        if (!issue.articles.some((a) => a.slug === d.slug)) issue.articles.push(printable(d.payload));
      } else if (!issue.briefs.some((b) => b.source.id === (d.payload as EditionBrief).source.id)) issue.briefs.push(d.payload as EditionBrief);
    }
    issue.articles.sort((a, b) => (place.get(`article/${a.slug}`) ?? 0) - (place.get(`article/${b.slug}`) ?? 0));
    issue.briefs.sort((a, b) => (place.get(`brief/${a.source.id}`) ?? 0) - (place.get(`brief/${b.source.id}`) ?? 0));
    delete issue.flags;
    delete issue.held;
    await writeFile(file, JSON.stringify(issue));
    index = [{ date, issue: issue.issue, headline: issue.articles[0]!.headline }, ...index.filter((e) => e.date !== date)].sort((a, b) => b.date.localeCompare(a.date));
    for (const d of today) done.add(d.id);
    if (!changed.includes(date)) changed.push(date);
    log(`${date}: ${today.filter((d) => d.kind === "article").length} stories and ${today.filter((d) => d.kind === "brief").length} briefs added.`);
  }
  if (changed.length) {
    await writeFile(path.join(dir, "index.json"), JSON.stringify(index));
    if (index[0]) await writeFile(path.join(dir, "latest.json"), await readFile(path.join(dir, `${index[0]!.date}.json`)));
  }

  // The newest approved week, and the newest approved version of each ongoing story.
  const weeks = fresh.filter((d) => d.kind === "week");
  if (weeks.length) {
    const week = weeks.reduce((a, b) => (b.id > a.id ? b : a));
    await writeFile(path.join(dir, "week.json"), JSON.stringify(week.payload as Week));
    for (const d of weeks) done.add(d.id);
    log("The weekly briefing was added.");
  }
  const topics = fresh.filter((d) => d.kind === "topic").sort((a, b) => a.id - b.id);
  if (topics.length) {
    const file = path.join(dir, "topics.json");
    const old = (await readJson<TopicFile>(file)) ?? { topics: [] };
    for (const d of topics) {
      const topic = d.payload as TopicFile["topics"][number];
      const n = old.topics.findIndex((t) => t.id === topic.id);
      if (n >= 0) old.topics[n] = { ...topic, checked: old.topics[n]!.checked > topic.checked ? old.topics[n]!.checked : topic.checked, seen: [...new Set([...old.topics[n]!.seen, ...topic.seen])].slice(0, 300) };
      else old.topics.push(topic);
      done.add(d.id);
    }
    await writeFile(file, JSON.stringify(old));
    log(`${topics.length} updates to the ongoing stories added.`);
  }
  await writeFile(doneFile, JSON.stringify([...done].sort((a, b) => a - b).slice(-3000)));
  return changed;
}

/** Whether a newly chosen week is due: once for each issue, once its stories are out. */
export function weekDue(state: NewsroomState, newest: string | undefined): boolean {
  return !!newest && !state.drafts.some((d) => d.kind === "week" && d.date >= newest);
}

/** The ongoing stories as the site has them, and as the desk should build on them: with updates still waiting for a decision. */
export function topicsInHand(published: TopicFile | null, drafts: Draft[], bases: TopicBase[] = TOPIC_BASES): { published: TopicFile; working: TopicFile } {
  const topics = currentTopics(published, bases);
  const working = topics.map((t) => {
    const waiting = drafts.filter((d) => d.kind === "topic" && d.slug === t.id && d.status === "pending").at(-1)?.payload as typeof t | undefined;
    return waiting && waiting.changed > t.changed ? { ...waiting, checked: t.checked, seen: [...new Set([...t.seen, ...waiting.seen])] } : t;
  });
  return { published: { topics }, working: { topics: working } };
}

/** After a check for news: the site keeps its approved words, and each changed account becomes a draft. */
export function holdTopics(published: TopicFile, working: TopicFile, checked: TopicFile): { file: TopicFile; drafts: NewDraft[] } {
  const said = (t?: TopicFile["topics"][number]) => t && JSON.stringify([t.now, t.next, t.updates]);
  return {
    file: { topics: published.topics.map((p) => ({ ...p, ...(({ checked, seen }) => ({ checked, seen }))(checked.topics.find((t) => t.id === p.id) ?? p) })) },
    drafts: checked.topics.filter((t) => said(t) !== said(working.topics.find((w) => w.id === t.id))).map((t) => ({ kind: "topic", slug: t.id, payload: t })),
  };
}
