/**
 * Discussions: reading and writing through Supabase. Reads go to tables and
 * views protected by row-level security; every write is a call to one of the
 * database's functions, which check permissions, limits, locks and slow mode
 * on the server. The app never decides who may do what.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export const CATEGORIES = [
  { slug: "sikhi", name: "Sikhi" },
  { slug: "punjab", name: "Punjab" },
  { slug: "diaspora", name: "Diaspora" },
  { slug: "politics", name: "Politics" },
  { slug: "history", name: "History" },
  { slug: "philosophy", name: "Philosophy" },
  { slug: "culture", name: "Culture" },
  { slug: "community", name: "Community" },
  { slug: "general", name: "General" },
] as const;
export type CategorySlug = (typeof CATEGORIES)[number]["slug"];
export const categoryName = (slug: string) => CATEGORIES.find((c) => c.slug === slug)?.name ?? "General";

export type Status = "pending" | "approved" | "review" | "blocked" | "removed";

export interface ArticleSnapshot {
  headline: string;
  kicker: string | null;
  image: string | null;
  published: string;
  url: string;
}

export interface DiscussionSummary {
  id: string;
  category: string;
  title: string;
  excerpt: string;
  article_key: string | null;
  article: ArticleSnapshot | null;
  status: Status;
  pinned: boolean;
  locked: boolean;
  reply_count: number;
  score: number;
  last_activity_at: string;
  created_at: string;
  author_id: string | null;
  replies_48h: number;
  replies_7d: number;
  topic_id: string | null;
  topic_name: string | null;
  /** How many different people replied in the last two days, and that weighted by how recently. */
  people_48h: number;
  trend: number;
  /** The reply people upvoted most, if anyone upvoted one. */
  top_reply: { id: string; author_id: string | null; body: string; score: number } | null;
  poll: Poll | null;
}

/** A poll as this reader may see it: counts only once they have voted or it has closed. */
export interface Poll {
  options: string[];
  closes_at: string;
  mine: number | null;
  votes: number;
  counts: number[] | null;
}

/** What members talk about, inside the nine subjects. Members create them by posting. */
export interface ForumTopic {
  id: string;
  name: string;
  category: string;
  discussion_count: number;
  active_7d: number;
  last_activity_at: string;
  member_count: number;
  about: string | null;
  rules: string | null;
}

export interface Discussion extends Omit<DiscussionSummary, "excerpt" | "replies_48h" | "replies_7d" | "topic_name" | "people_48h" | "trend" | "top_reply" | "poll"> {
  body: string;
  status_reason: string | null;
  slow_mode_seconds: number;
  edited_at: string | null;
}

export interface Reply {
  id: string;
  discussion_id: string;
  parent_id: string | null;
  depth: number;
  author_id: string | null;
  body: string;
  status: Status;
  status_reason: string | null;
  score: number;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
}

export interface PublicProfile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  is_moderator: boolean;
  public_history: boolean;
  created_at: string;
}

export interface Profile extends Omit<PublicProfile, "is_moderator"> {
  role: "member" | "moderator" | "admin";
  is_beta: boolean;
  is_minor: boolean;
  notify_replies: boolean;
  notify_followed: boolean;
  moderation_status: Status;
  deleted_at: string | null;
}

/**
 * foryou: lively discussions, leaning toward the reader's topics. trending: most
 * different people replying lately. news: this week's stories. week, top,
 * stories: the orders on a topic's own page. mine: the topics the reader joined.
 */
export type Listing = "foryou" | "trending" | "news" | "new" | "week" | "top" | "stories" | "mine" | "bookmarks";

/** "Trending" needs at least this many discussions with this many different people in them, so a quiet week never looks busy. */
export const TRENDING_MIN = { discussions: 3, people: 3 };

/** At least this much real activity before "Most discussed" is shown anywhere, so it never looks busier than it is. */
export const MOST_DISCUSSED_MIN = { discussions: 3, replies: 2 };

const PAGE = 20;

function client() {
  const sb = supabase();
  if (!sb) throw new Error("Discussions are not set up.");
  return sb;
}

/** Turns a database error into the sentence it carries (the functions raise readable messages). */
export function messageOf(err: unknown): string {
  const m = (err as { message?: string })?.message ?? String(err);
  if (/JWT|session/i.test(m)) return "Please sign in again.";
  if (/network|fetch/i.test(m)) return "Couldn't reach Discussions. Check your connection.";
  return m.replace(/^.*?: /, "");
}

// ——— session and profile ———

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sb = supabase();
    if (!sb) {
      setReady(true);
      return;
    }
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return { session, ready, uid: session?.user.id ?? null, verified: !!session?.user.email_confirmed_at };
}

export function useMyProfile(uid: string | null) {
  return useQuery({
    queryKey: ["profile", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await client().from("profiles").select("*").eq("id", uid!).maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
}

/** Public names for a set of authors, for bylines. */
export function useAuthors(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((i): i is string => !!i))].sort();
  return useQuery({
    queryKey: ["authors", wanted],
    enabled: wanted.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await client().from("public_profiles").select("*").in("id", wanted);
      if (error) throw error;
      return new Map((data as PublicProfile[]).map((p) => [p.id, p]));
    },
  });
}

export const authorName = (p: PublicProfile | undefined, id: string | null) => (!id ? "[deleted]" : p ? p.display_name || p.username : "member");

export function usePostingMode() {
  return useQuery({
    queryKey: ["posting-mode"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await client().from("app_settings").select("value").eq("key", "posting_mode").maybeSingle();
      if (error) throw error;
      return ((data?.value as string) ?? "off") as "off" | "beta" | "open";
    },
  });
}

// ——— listings ———

export function useDiscussionList({ listing, category = null, topic = null, search = "", page = 0, uid, size = PAGE, enabled = true }: { listing: Listing; category?: string | null; topic?: string | null; search?: string; page?: number; uid: string | null; size?: number; enabled?: boolean }) {
  return useQuery({
    queryKey: ["discussions", listing, category, topic, search, page, uid, size],
    enabled,
    queryFn: async () => {
      const sb = client();
      let q = sb.from("discussion_list").select("*", { count: "exact" }).eq("status", "approved");
      if (category) q = q.eq("category", category);
      if (topic) q = q.eq("topic_id", topic);
      if (search.trim()) q = q.textSearch("search", search.trim(), { type: "websearch", config: "simple" });
      if (listing === "bookmarks" || listing === "mine") {
        if (!uid) return { items: [] as DiscussionSummary[], total: 0 };
        const column = listing === "mine" ? "topic_id" : "discussion_id";
        const { data: own, error: failed } = await sb.from(listing === "mine" ? "topic_follows" : "bookmarks").select(column).eq("user_id", uid).order("created_at", { ascending: false }).limit(200);
        if (failed) throw failed;
        if (!own.length) return { items: [], total: 0 };
        q = q.in(listing === "mine" ? "topic_id" : "id", (own as unknown as Record<string, string>[]).map((r) => r[column]!));
      }
      if (listing === "foryou") q = q.order("pinned", { ascending: false }).order("for_you", { ascending: false });
      if (listing === "trending") q = q.gte("people_48h", TRENDING_MIN.people).gte("last_activity_at", daysAgo(2)).order("trend", { ascending: false });
      if (listing === "news") q = q.not("article_key", "is", null).gte("article_key", daysAgo(7).slice(0, 10)).lt("article_key", "3").order("replies_7d", { ascending: false });
      if (listing === "week") q = q.order("replies_7d", { ascending: false });
      if (listing === "top") q = q.order("reply_count", { ascending: false });
      if (listing === "stories") q = q.not("article_key", "is", null);
      q = q.order(listing === "new" ? "created_at" : "last_activity_at", { ascending: false }).range(page * size, page * size + size - 1);
      const { data, error, count } = await q;
      if (error) throw error;
      return { items: (data ?? []) as DiscussionSummary[], total: count ?? 0 };
    },
  });
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** Topics with their real counts: the busiest first, or by name. A page's worth of search, a subject, or all of them. */
export function useForumTopics({ category = null, search = "", ids, order = "active", limit = 500 }: { category?: string | null; search?: string; ids?: string[]; order?: "active" | "name" | "newest"; limit?: number }) {
  return useQuery({
    queryKey: ["forum-topics", category, search, ids, order, limit],
    enabled: !!supabase() && (!ids || ids.length > 0),
    queryFn: async () => {
      let q = client().from("topic_list").select("*", { count: "exact" });
      if (category) q = q.eq("category", category);
      if (ids) q = q.in("id", ids);
      const words = search.trim().replace(/[%_\\,()]/g, " ").trim();
      if (words) q = q.ilike("name", `%${words}%`);
      if (order === "name") q = q.order("name");
      else if (order === "newest") q = q.order("created_at", { ascending: false });
      else q = q.order("discussion_count", { ascending: false }).order("last_activity_at", { ascending: false });
      const { data, error, count } = await q.limit(limit);
      if (error) throw error;
      return { items: (data ?? []) as ForumTopic[], total: count ?? 0 };
    },
  });
}

/** Topics that already exist close to a name being typed. */
export function useSimilarTopics(name: string) {
  return useQuery({
    queryKey: ["similar-topics", name],
    enabled: !!supabase() && name.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await client().rpc("similar_topics", { p_name: name });
      if (error) throw error;
      return (data ?? []) as Pick<ForumTopic, "id" | "name" | "category" | "discussion_count">[];
    },
  });
}

/** The topics the signed-in reader joined, with how much is new in each since they last looked. Private to them. */
export function useMyTopics(uid: string | null) {
  return useQuery({
    queryKey: ["my-topics", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await client().rpc("my_topics");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; category: string; fresh: number }[];
    },
  });
}

export function usePinned() {
  return useQuery({
    queryKey: ["discussions", "pinned"],
    queryFn: async () => {
      const { data, error } = await client().from("discussion_list").select("*").eq("status", "approved").eq("pinned", true).order("last_activity_at", { ascending: false }).limit(4);
      if (error) throw error;
      return (data ?? []) as DiscussionSummary[];
    },
  });
}

/** The most discussed of the last week, only once there is enough real activity to call anything "most discussed". */
export function useMostDiscussed(limit = 4) {
  return useQuery({
    queryKey: ["discussions", "most-discussed", limit],
    enabled: !!supabase(),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await client().from("discussion_list").select("*").eq("status", "approved").gte("replies_7d", MOST_DISCUSSED_MIN.replies).order("replies_7d", { ascending: false }).limit(limit);
      if (error) throw error;
      const items = (data ?? []) as DiscussionSummary[];
      return items.length >= MOST_DISCUSSED_MIN.discussions ? items : [];
    },
  });
}

// ——— one discussion ———

export function useDiscussion(id: string | undefined) {
  return useQuery({
    queryKey: ["discussion", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await client().from("discussions").select("id, category, title, body, article_key, article, status, status_reason, pinned, locked, slow_mode_seconds, reply_count, score, last_activity_at, created_at, edited_at, author_id, topic_id").eq("id", id!).maybeSingle();
      if (error) throw error;
      return data as Discussion | null;
    },
  });
}

export function useReplies(discussionId: string | undefined) {
  return useQuery({
    queryKey: ["replies", discussionId],
    enabled: !!discussionId,
    queryFn: async () => {
      const { data, error } = await client().from("replies").select("*").eq("discussion_id", discussionId!).order("created_at", { ascending: true }).limit(500);
      if (error) throw error;
      return (data ?? []) as Reply[];
    },
  });
}

/** The signed-in user's own marks on a discussion: whether they follow and bookmarked it, and what they upvoted. */
export function useMyMarks(discussionId: string | undefined, uid: string | null) {
  return useQuery({
    queryKey: ["marks", discussionId, uid],
    enabled: !!discussionId && !!uid,
    queryFn: async () => {
      const sb = client();
      const [f, b, v] = await Promise.all([
        sb.from("follows").select("discussion_id").eq("discussion_id", discussionId!).eq("user_id", uid!),
        sb.from("bookmarks").select("discussion_id").eq("discussion_id", discussionId!).eq("user_id", uid!),
        sb.from("votes").select("target_type, target_id").eq("user_id", uid!),
      ]);
      for (const r of [f, b, v]) if (r.error) throw r.error;
      return { following: !!f.data?.length, bookmarked: !!b.data?.length, voted: new Set((v.data ?? []).map((x) => `${x.target_type}:${x.target_id}`)) };
    },
  });
}

/** What the reader has upvoted and saved, for a whole page of posts at once. */
export function useMyVotes(uid: string | null) {
  return useQuery({
    queryKey: ["my-votes", uid],
    enabled: !!uid,
    queryFn: async () => {
      const sb = client();
      const [v, b] = await Promise.all([sb.from("votes").select("target_id").eq("user_id", uid!).eq("target_type", "discussion"), sb.from("bookmarks").select("discussion_id").eq("user_id", uid!)]);
      for (const r of [v, b]) if (r.error) throw r.error;
      return { voted: new Set((v.data ?? []).map((x) => x.target_id as string)), saved: new Set((b.data ?? []).map((x) => x.discussion_id as string)) };
    },
  });
}

/** People the reader muted or blocked, whose replies start folded away. */
export function useHiddenPeople(uid: string | null) {
  return useQuery({
    queryKey: ["hidden-people", uid],
    enabled: !!uid,
    queryFn: async () => {
      const sb = client();
      const [m, b] = await Promise.all([sb.from("mutes").select("muted_id"), sb.from("blocks").select("blocked_id")]);
      for (const r of [m, b]) if (r.error) throw r.error;
      return new Set([...(m.data ?? []).map((x) => x.muted_id as string), ...(b.data ?? []).map((x) => x.blocked_id as string)]);
    },
  });
}

/** The poll on one discussion, if it has one. */
export function usePoll(id: string | undefined) {
  return useQuery({
    queryKey: ["poll", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await client().rpc("poll_of", { p_discussion: id });
      if (error) throw error;
      return data as Poll | null;
    },
  });
}

/** Clears a topic's "new" count once the reader has opened it. */
export async function markTopicSeen(id: string) {
  await client().rpc("mark_topic_seen", { p_topic: id });
}

/** The related discussions: the same topic if it has one, otherwise the same subject, most recently active. */
export function useRelated(d: Discussion | null | undefined) {
  return useQuery({
    queryKey: ["related", d?.id],
    enabled: !!d,
    queryFn: async () => {
      const { data, error } = await client().from("discussion_list").select("*").eq("status", "approved").eq(d!.topic_id ? "topic_id" : "category", d!.topic_id ?? d!.category).neq("id", d!.id).order("last_activity_at", { ascending: false }).limit(4);
      if (error) throw error;
      return (data ?? []) as DiscussionSummary[];
    },
  });
}

/** The canonical discussion for an article, if one has been started. */
export function useArticleDiscussion(articleKey: string, enabled = true) {
  return useQuery({
    queryKey: ["article-discussion", articleKey],
    enabled: enabled && !!supabase(),
    queryFn: async () => {
      const { data, error } = await client().from("discussion_list").select("id, reply_count, status").eq("article_key", articleKey).maybeSingle();
      if (error) throw error;
      return data as Pick<DiscussionSummary, "id" | "reply_count" | "status"> | null;
    },
  });
}

// ——— writes: every one a database function ———

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export function useDiscussionActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries();
  const m = <A,>(fn: (a: A) => Promise<unknown>) => useMutation({ mutationFn: fn, onSuccess: refresh });
  return {
    start: m((a: { category: string; title: string; body: string; topic: string; poll: string[] | null }) => rpc<string>("start_discussion", { p_category: a.category, p_title: a.title, p_body: a.body, p_topic: a.topic, p_poll: a.poll })),
    startForArticle: m((a: { articleKey: string; article: ArticleSnapshot; category: string; body: string; topic: string | null }) =>
      rpc<string>("start_article_discussion", { p_article_key: a.articleKey, p_article: a.article, p_category: a.category, p_body: a.body, p_topic: a.topic }),
    ),
    reply: m((a: { discussion: string; parent: string | null; body: string }) => rpc<string>("post_reply", { p_discussion: a.discussion, p_parent: a.parent, p_body: a.body })),
    edit: m((a: { type: "discussion" | "reply"; id: string; title?: string; body: string }) => rpc("edit_post", { p_type: a.type, p_id: a.id, p_title: a.title ?? null, p_body: a.body })),
    remove: m((a: { type: "discussion" | "reply"; id: string }) => rpc("delete_post", { p_type: a.type, p_id: a.id })),
    vote: m((a: { type: "discussion" | "reply"; id: string }) => rpc<boolean>("toggle_vote", { p_type: a.type, p_id: a.id })),
    follow: m((a: { id: string; on: boolean }) => rpc("set_follow", { p_discussion: a.id, p_on: a.on })),
    followTopic: m((a: { id: string; on: boolean }) => rpc("set_topic_follow", { p_topic: a.id, p_on: a.on })),
    describeTopic: m((a: { id: string; about: string; rules: string }) => rpc("describe_topic", { p_id: a.id, p_about: a.about, p_rules: a.rules })),
    votePoll: m((a: { id: string; choice: number }) => rpc("vote_poll", { p_discussion: a.id, p_choice: a.choice })),
    bookmark: m((a: { id: string; on: boolean }) => rpc("set_bookmark", { p_discussion: a.id, p_on: a.on })),
    savePage: m((a: { key: string; title: string; on: boolean }) => rpc("set_saved_page", { p_key: a.key, p_title: a.title, p_on: a.on })),
    report: m((a: { type: "discussion" | "reply" | "profile"; id: string; reason: string; note: string }) => rpc("report", { p_type: a.type, p_id: a.id, p_reason: a.reason, p_note: a.note || null })),
  };
}

export const REPORT_REASONS = [
  { value: "harassment", label: "Harassment or a personal attack" },
  { value: "hate", label: "Hatred toward a religion or community" },
  { value: "threats", label: "Threats or incitement to violence" },
  { value: "extremism", label: "Violent extremist propaganda or recruitment" },
  { value: "doxxing", label: "Someone's private information" },
  { value: "minors", label: "Inappropriate content involving a minor" },
  { value: "graphic", label: "Graphic violence" },
  { value: "impersonation", label: "Impersonation" },
  { value: "spam", label: "Spam or a scam" },
  { value: "other", label: "Something else" },
] as const;

/** "3 hours ago", "Dec 18". */
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: new Date(iso).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
}

/** Splits a post into text and links, so links can be shown as links without ever rendering HTML. */
export function linkify(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  const re = /\bhttps?:\/\/[^\s<>"')\]]+/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    const href = m[0].replace(/[.,;:!?]+$/, "");
    out.push({ text: href, href });
    last = m.index! + href.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Arranges replies into threads. The first level can put the most upvoted, the newest or the most answered first; answers under a reply stay in order. */
export function thread(replies: Reply[], order: "top" | "newest" | "active" = "newest"): { reply: Reply; children: ReturnType<typeof thread> }[] {
  const byParent = new Map<string | null, Reply[]>();
  for (const r of replies) byParent.set(r.parent_id, [...(byParent.get(r.parent_id) ?? []), r]);
  const build = (parent: string | null): ReturnType<typeof thread> => (byParent.get(parent) ?? []).map((reply) => ({ reply, children: build(reply.id) }));
  const first = build(null);
  const size = (n: { children: ReturnType<typeof thread> }): number => n.children.reduce((s, c) => s + 1 + size(c), 0);
  if (order === "active") return first.sort((a, b) => size(b) - size(a) || b.reply.score - a.reply.score);
  return order === "top" ? first.sort((a, b) => b.reply.score - a.reply.score || a.reply.created_at.localeCompare(b.reply.created_at)) : first.reverse();
}
