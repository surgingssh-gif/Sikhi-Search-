/**
 * The Discussions feed: a quiet three-column page with the reader's topics on
 * the left, posts in the middle and what people are talking about on the
 * right. Each topic and member has a soft colour of their own, worked out from
 * their name, so no pictures have to be made or checked.
 */
import { Link, router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { ago, authorName, CATEGORIES, categoryName, messageOf, TRENDING_MIN, useAuthors, useDiscussionActions, useDiscussionList, useForumTopics, useMyProfile, useMyTopics, useMyVotes, useSession, type DiscussionSummary, type ForumTopic, type Poll, type PublicProfile } from "@/lib/discussions";
import { joinHref } from "@/lib/signin";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";
import { BetaNote, discussionHref } from "./Discussions";
import { ALL_TOPICS, articleImage, count, ForumSearch, topicHref } from "./Forum";
import { Thumb } from "./Magazine";
import { Screen } from "./Screen";
import { Text } from "./Text";
import { ErrorState, Loading } from "./ui";

// ——— colour ———

/** Six quiet colours: the mark, the wash behind it and text on that wash, for the light and dark page. */
const TINTS = [
  { mark: "#25466B", wash: "#E3EAF1", text: "#25466B", darkWash: "#1D2A3A", darkText: "#A9C4E4" },
  { mark: "#7E3038", wash: "#F3E4E3", text: "#7E3038", darkWash: "#36211F", darkText: "#E5AFA9" },
  { mark: "#6B7048", wash: "#E9EBDD", text: "#51562F", darkWash: "#282B1D", darkText: "#C5CB9F" },
  { mark: "#A5793A", wash: "#F5EAD7", text: "#7A5420", darkWash: "#33291A", darkText: "#E2BF8A" },
  { mark: "#5B4A5E", wash: "#ECE6EE", text: "#5B4A5E", darkWash: "#2C2530", darkText: "#CDB9D3" },
  { mark: "#3E5F5B", wash: "#E0EBE8", text: "#35524E", darkWash: "#1E2E2B", darkText: "#A6CCC5" },
] as const;

function useTint(name: string) {
  const { dark } = useTheme();
  // A small hash that spreads similar names over all six colours.
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  const t = TINTS[((h ^ (h >>> 13)) >>> 0) % TINTS.length]!;
  return { mark: dark ? t.darkText : t.mark, wash: dark ? t.darkWash : t.wash, text: dark ? t.darkText : t.text };
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const t = useTint(name);
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.wash, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: FONT.sansBold, fontSize: Math.round(size * 0.38), lineHeight: Math.round(size * 0.5), color: t.text }}>{([...name.replace(/^[^\p{L}\p{N}]+/u, "")][0] ?? "?").toUpperCase()}</Text>
    </View>
  );
}

function Dot({ name }: { name: string }) {
  return <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: useTint(name).mark }} />;
}

/** A topic's name on its own soft colour. */
export function TopicTag({ id, name }: { id: string | null; name: string }) {
  const t = useTint(name);
  const tag = <Text numberOfLines={1} style={{ fontFamily: FONT.sansBold, fontSize: 11.5, lineHeight: 16, color: t.text }}>{name}</Text>;
  const box = { backgroundColor: t.wash, paddingHorizontal: 9, paddingVertical: 3, maxWidth: "100%" as const };
  return id ? <Link href={topicHref(id)} asChild><Pressable accessibilityRole="link" style={box}>{tag}</Pressable></Link> : <View style={box}>{tag}</View>;
}

// ——— the page ———

export function useColumns() {
  const { width } = useWindowDimensions();
  return { three: width >= 1100, side: width >= 780, narrow: width < 780 };
}

export type Place = "home" | "popular" | "news" | "saved" | "topics";
const PLACES: { key: Place; label: string; href: Href }[] = [
  { key: "home", label: "Home", href: "/discussions" },
  { key: "popular", label: "Popular", href: "/discussions?tab=popular" as Href },
  { key: "news", label: "This week's news", href: "/discussions?tab=news" as Href },
  { key: "saved", label: "Saved", href: "/discussions?tab=saved" as Href },
];

/** Every Discussions page: the search, the reader's topics, the page itself, and a side column. */
export function CommunityPage({ place, topic, right, children, query, onQuery }: { place?: Place; topic?: string; right?: ReactNode; children: ReactNode; query?: string; onQuery?: (q: string) => void }) {
  const { three, side } = useColumns();
  const [own, setOwn] = useState("");
  const text = query ?? own;
  return (
    <Screen masthead>
      <View style={{ gap: side ? 24 : 16 }}>
        <ForumSearch value={text} onChange={onQuery ?? setOwn} placeholder="Search discussions and topics" onSubmit={onQuery ? undefined : () => own.trim().length >= 2 && router.push(`/discussions?q=${encodeURIComponent(own.trim())}` as Href)} />
        {side ? null : <Chips place={place} topic={topic} />}
        <BetaNote />
        <View style={{ flexDirection: side ? "row" : "column", gap: three ? 44 : side ? 32 : 28, alignItems: side ? "flex-start" : "stretch" }}>
          {side ? <Sidebar place={place} topic={topic} /> : null}
          <View style={side ? { flex: 1, minWidth: 0, gap: 28 } : { gap: 28 }}>
            {children}
            {!three && right ? <View style={{ gap: 24 }}>{right}</View> : null}
          </View>
          {three && right ? <View style={{ width: 272, gap: 24 }}>{right}</View> : null}
        </View>
      </View>
    </Screen>
  );
}

function SideRow({ label, href, on, dot, fresh }: { label: string; href: Href; on?: boolean; dot?: boolean; fresh?: number }) {
  const { colors } = useTheme();
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" accessibilityState={{ selected: !!on }} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 }}>
        {({ hovered }: { hovered?: boolean }) => (
          <>
            {dot ? <Dot name={label} /> : null}
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: on ? FONT.sansBold : FONT.sansMedium, fontSize: 13.5, lineHeight: 19, color: on ? colors.accentInk : hovered ? colors.ink : colors.inkSoft }}>{label}</Text>
            {fresh ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 11, lineHeight: 15, color: colors.accentInk }}>{fresh} new</Text> : null}
          </>
        )}
      </Pressable>
    </Link>
  );
}

function SideHead({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 14.5, lineHeight: 20, color: colors.ink, paddingBottom: 3 }}>{children}</Text>;
}

/** The filled button that starts a discussion, under the topic being read if there is one. */
export function StartButton({ topic }: { topic?: Pick<ForumTopic, "name" | "category"> }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(startHref(uid, topic))} style={({ pressed }) => ({ backgroundColor: colors.accent, paddingVertical: 10, alignItems: "center", opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 13, lineHeight: 18, color: colors.onAccent }}>Start a discussion</Text>
    </Pressable>
  );
}
const startHref = (uid: string | null, topic?: Pick<ForumTopic, "name" | "category">): Href =>
  !uid ? joinHref(topic ? `/discussions/new?topic=${encodeURIComponent(topic.name)}&category=${topic.category}` : "/discussions/new") : topic ? { pathname: "/discussions/new", params: { topic: topic.name, category: topic.category } } : "/discussions/new";

function Sidebar({ place, topic }: { place?: Place; topic?: string }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  const mine = useMyTopics(uid);
  const block = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 14, marginTop: 14 };
  return (
    <View style={{ width: 186 }}>
      <StartButton />
      <View style={{ paddingTop: 10 }}>
        {PLACES.map((p) => <SideRow key={p.key} label={p.label} href={p.href} on={p.key === place} />)}
        <SideRow label={uid ? "Your account" : "Sign in"} href={uid ? "/account" : joinHref(undefined, "in")} />
      </View>
      {mine.data?.length ? (
        <View style={block}>
          <SideHead>Your topics</SideHead>
          {mine.data.slice(0, 10).map((t) => <SideRow key={t.id} label={t.name} href={topicHref(t.id)} dot on={t.id === topic} fresh={t.id === topic ? 0 : t.fresh} />)}
        </View>
      ) : null}
      <View style={block}>
        <SideHead>Browse</SideHead>
        {CATEGORIES.map((c) => <SideRow key={c.slug} label={c.name} href={`/discussions/topics?subject=${c.slug}` as Href} />)}
        <SideRow label="All topics" href={ALL_TOPICS} on={place === "topics"} />
      </View>
    </View>
  );
}

/** On a phone, the sidebar becomes a row to swipe. */
function Chips({ place, topic }: { place?: Place; topic?: string }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  const mine = useMyTopics(uid);
  const chip = (label: string, href: Href, on?: boolean, fresh?: number) => (
    <Link key={label} href={href} asChild>
      <Pressable accessibilityRole="link" accessibilityState={{ selected: !!on }} style={{ backgroundColor: on ? colors.accent : colors.sunken, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text style={{ fontFamily: on ? FONT.sansBold : FONT.sansMedium, fontSize: 13, lineHeight: 17, color: on ? colors.onAccent : colors.inkSoft }}>{label}{fresh && !on ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 11.5, lineHeight: 17, color: colors.accentInk }}>  {fresh} new</Text> : null}</Text>
      </Pressable>
    </Link>
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -(SPACE.xl - 4) }} contentContainerStyle={{ gap: 8, paddingHorizontal: SPACE.xl - 4 }}>
      {PLACES.slice(0, 3).map((p) => chip(p.label, p.href, p.key === place))}
      {(mine.data ?? []).slice(0, 8).map((t) => chip(t.name, topicHref(t.id), t.id === topic, t.fresh))}
      {chip("All topics", ALL_TOPICS, place === "topics")}
      {uid ? chip("Saved", PLACES[3]!.href, place === "saved") : null}
      {chip(uid ? "Your account" : "Sign in", uid ? "/account" : joinHref(undefined, "in"))}
    </ScrollView>
  );
}

/** The grey line that opens the writing page. */
export function StartLine({ topic }: { topic?: Pick<ForumTopic, "name" | "category"> }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  const me = useMyProfile(uid);
  const words = topic ? `Say something in ${topic.name}` : "Ask a question or start a discussion";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={words} onPress={() => router.push(startHref(uid, topic))} style={{ backgroundColor: colors.sunken, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13 }}>
      {me.data ? <Avatar name={me.data.username} size={28} /> : null}
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: FONT.serif, fontSize: 15, lineHeight: 28, color: colors.inkFaint }}>{words}</Text>
    </Pressable>
  );
}

/** Words over a thin rule, the chosen one marked. */
export function FeedTabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }}>
      {tabs.map((t) => (
        <Pressable key={t.key} onPress={() => onChange(t.key)} accessibilityRole="tab" accessibilityState={{ selected: t.key === value }} hitSlop={6} style={{ borderBottomWidth: 2, borderBottomColor: t.key === value ? colors.ink : "transparent", paddingBottom: 9 }}>
          {({ hovered }: { hovered?: boolean }) => <Text style={{ fontFamily: t.key === value ? FONT.sansBold : FONT.sansMedium, fontSize: 13.5, lineHeight: 18, color: t.key === value || hovered ? colors.ink : colors.inkFaint }}>{t.label}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

// ——— posts ———

/** "▲ 42", a button for anyone signed in. */
export function Upvote({ score, on, onPress, label }: { score: number; on?: boolean; onPress: () => void; label: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${on ? "Take back your upvote on" : "Upvote"} ${label}, ${score}`} accessibilityState={{ selected: !!on }} hitSlop={8}>
      {({ hovered }: { hovered?: boolean }) => <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, lineHeight: 17, color: on || hovered ? colors.accentInk : colors.inkFaint }}><Text style={{ fontSize: 13, lineHeight: 17, color: on || hovered ? colors.accentInk : colors.inkFaint }}>▲</Text> <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, lineHeight: 17, color: on || hovered ? colors.accentInk : colors.ink }}>{score}</Text></Text>}
    </Pressable>
  );
}

export function QuietAction({ label, onPress, on }: { label: string; onPress: () => void; on?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} hitSlop={8}>
      {({ hovered }: { hovered?: boolean }) => <Text style={{ fontFamily: on ? FONT.sansBold : FONT.sansMedium, fontSize: 12.5, lineHeight: 17, color: on ? colors.accentInk : hovered ? colors.ink : colors.inkFaint }}>{label}</Text>}
    </Pressable>
  );
}

/** Shares a discussion's address: the phone's own sheet in the app, or a copied link on the website. */
export function ShareAction({ id, title }: { id: string; title: string }) {
  const [done, setDone] = useState<string | null>(null);
  const base = (process.env.EXPO_PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
  return (
    <QuietAction
      label={done ?? "Share"}
      onPress={async () => {
        try {
          if (Platform.OS === "web") {
            await navigator.clipboard.writeText(`${window.location.origin}${base}/discussions/${id}`);
            setDone("Link copied");
          } else await Share.share({ message: `${title}\nhttps://surgingssh-gif.github.io/Sikhi-Search-/discussions/${id}` });
        } catch {
          setDone(Platform.OS === "web" ? "Couldn't copy the link" : null);
        }
        setTimeout(() => setDone(null), 2500);
      }}
    />
  );
}

/** The Sikhe story a discussion is about. The headline is left out when it is already the title. */
export function StoryBox({ article, articleKey, title }: { article: NonNullable<DiscussionSummary["article"]>; articleKey: string | null; title: string }) {
  const { colors } = useTheme();
  const image = articleImage(article);
  const same = title.trim() === article.headline.trim() || article.headline.startsWith(title.trim());
  if (!articleKey) return null;
  return (
    <Link href={`/issue/${articleKey}` as Href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`Read the story: ${article.headline}`} style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.line }}>
        {({ hovered }: { hovered?: boolean }) => (
          <>
            {image ? <Thumb image={image} width={112} aspect={1.35} /> : null}
            <View style={{ flex: 1, minWidth: 0, gap: 3, paddingHorizontal: 13, paddingVertical: 9 }}>
              {same ? null : <Text numberOfLines={2} style={{ fontFamily: FONT.headline, fontSize: 14.5, lineHeight: 19, color: colors.ink }}>{article.headline}</Text>}
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>Sikhe  ·  <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, color: colors.accentInk, textDecorationLine: hovered ? "underline" : "none" }}>Read the story ›</Text></Text>
            </View>
          </>
        )}
      </Pressable>
    </Link>
  );
}

function timeLeft(iso: string) {
  const h = (Date.parse(iso) - Date.now()) / 3_600_000;
  return h <= 0 ? "Closed" : h < 1 ? "Closes within the hour" : h < 24 ? `${count(Math.round(h), "hour", "hours")} left` : `${count(Math.round(h / 24), "day", "days")} left`;
}

/** A poll: options to press, then the split once this reader has voted or it has closed. */
export function PollBox({ id, poll, locked }: { id: string; poll: Poll; locked?: boolean }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  const { votePoll } = useDiscussionActions();
  const [error, setError] = useState<string | null>(null);
  const closed = locked || Date.parse(poll.closes_at) <= Date.now();
  return (
    <View style={{ gap: 6 }}>
      {poll.options.map((o, n) => {
        const share = poll.counts ? Math.round((100 * (poll.counts[n] ?? 0)) / Math.max(1, poll.votes)) : null;
        const mine = poll.mine === n + 1;
        return (
          <Pressable
            key={n}
            disabled={closed || votePoll.isPending}
            accessibilityRole="radio"
            accessibilityState={{ checked: mine, disabled: closed }}
            accessibilityLabel={share === null ? o : `${o}, ${share} percent`}
            onPress={async () => {
              if (!uid) return router.push(joinHref());
              try {
                await votePoll.mutateAsync({ id, choice: n + 1 });
                setError(null);
              } catch (e) {
                setError(messageOf(e));
              }
            }}
            style={({ hovered }: { hovered?: boolean }) => ({ borderWidth: 1, borderColor: hovered && !closed ? colors.accentInk : colors.line, minHeight: 36, justifyContent: "center" })}
          >
            {share === null ? null : <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${share}%`, backgroundColor: colors.accentWash }} />}
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 13, paddingVertical: 8 }}>
              <Text style={{ flex: 1, fontFamily: mine ? FONT.sansBold : FONT.sansMedium, fontSize: 13, lineHeight: 18, color: colors.ink }}>{o}{mine ? "  ✓" : ""}</Text>
              {share === null ? null : <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, lineHeight: 18, color: colors.ink }}>{share}%</Text>}
            </View>
          </Pressable>
        );
      })}
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>
        {[count(poll.votes, "vote", "votes"), closed ? "Closed" : timeLeft(poll.closes_at), poll.counts ? null : uid ? "Vote to see the results" : "Sign in to vote"].filter(Boolean).join("  ·  ")}
      </Text>
      {error ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.danger }}>{error}</Text> : null}
    </View>
  );
}

/** One post in the feed: who asked, under which topic, the story or poll with it, and the best reply so far. */
function Post({ d, authors, voted, saved, inTopic, first }: { d: DiscussionSummary; authors?: Map<string, PublicProfile>; voted?: boolean; saved?: boolean; inTopic?: boolean; first?: boolean }) {
  const { colors } = useTheme();
  const { narrow } = useColumns();
  const { uid } = useSession();
  const actions = useDiscussionActions();
  const [error, setError] = useState<string | null>(null);
  const name = authorName(d.author_id ? authors?.get(d.author_id) : undefined, d.author_id);
  const act = async (f: () => Promise<unknown>) => {
    if (!uid) return router.push(joinHref());
    try {
      await f();
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const top = d.top_reply;
  const topName = top ? authorName(top.author_id ? authors?.get(top.author_id) : undefined, top.author_id) : "";
  const note = [d.pinned ? "Pinned" : null, name, ago(d.created_at).replace(" ago", ""), d.locked ? "Locked" : null].filter(Boolean).join("  ·  ");
  return (
    <View style={{ flexDirection: "row", gap: narrow ? 0 : 15, paddingVertical: narrow ? 20 : 25, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: colors.line }}>
      {narrow ? null : <Avatar name={name} />}
      <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 9, rowGap: 6, minHeight: 22 }}>
            {narrow ? <Avatar name={name} size={24} /> : null}
            {inTopic ? null : <TopicTag id={d.topic_id} name={d.topic_name ?? categoryName(d.category)} />}
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 16, color: colors.inkFaint }}>{note}</Text>
          </View>
          <Link href={discussionHref(d.id)} asChild>
            <Pressable accessibilityRole="link" style={{ gap: 5 }}>
              {({ hovered }: { hovered?: boolean }) => (
                <>
                  <Text style={{ fontFamily: FONT.headline, fontSize: narrow ? 17.5 : 18.5, lineHeight: narrow ? 23 : 25, letterSpacing: -0.1, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }}>{d.title}</Text>
                  {d.excerpt ? <Text numberOfLines={4} style={{ fontFamily: FONT.serif, fontSize: 15, lineHeight: 22, color: colors.inkSoft }}>{d.excerpt.length >= 280 ? `${d.excerpt.trimEnd()}…` : d.excerpt}</Text> : null}
                </>
              )}
            </Pressable>
          </Link>
        </View>
        {d.article ? <StoryBox article={d.article} articleKey={d.article_key} title={d.title} /> : null}
        {d.poll ? <PollBox id={d.id} poll={d.poll} locked={d.locked} /> : null}
        {top ? (
          <View accessibilityLabel={`Top reply, by ${topName}`} style={{ flexDirection: "row", gap: 10, borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: 14, paddingVertical: 2 }}>
            <Avatar name={topName} size={26} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 17, color: colors.ink }}>{topName}</Text>
              <Text numberOfLines={4} style={{ fontFamily: FONT.serif, fontSize: 14.5, lineHeight: 20.5, color: colors.ink }}>{top.body.length >= 240 ? `${top.body.trimEnd()}…` : top.body}</Text>
            </View>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 22, rowGap: 8 }}>
          <Upvote score={d.score} on={voted} label={d.title} onPress={() => act(() => actions.vote.mutateAsync({ type: "discussion", id: d.id }))} />
          <QuietAction label={d.reply_count ? count(d.reply_count, "reply", "replies") : "Reply"} onPress={() => router.push(discussionHref(d.id))} />
          <QuietAction label={saved ? "Saved" : "Save"} on={saved} onPress={() => act(() => actions.bookmark.mutateAsync({ id: d.id, on: !saved }))} />
          <ShareAction id={d.id} title={d.title} />
        </View>
        {error ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.danger }}>{error}</Text> : null}
      </View>
    </View>
  );
}

/** A page of posts, with its own loading, error and empty words. */
export function Feed({ q, empty, inTopic }: { q: ReturnType<typeof useDiscussionList>; empty: string; inTopic?: boolean }) {
  const { uid } = useSession();
  const items = q.data?.items ?? [];
  const authors = useAuthors(items.flatMap((d) => [d.author_id, d.top_reply?.author_id ?? null]));
  const marks = useMyVotes(uid);
  if (q.isPending) return <Loading label="Opening discussions…" />;
  if (q.error) return <ErrorState message="Discussions couldn't be loaded." onRetry={() => q.refetch()} />;
  if (!items.length) return <Text variant="small" color="inkFaint" style={{ paddingVertical: SPACE.xl }}>{empty}</Text>;
  return <View>{items.map((d, n) => <Post key={d.id} d={d} authors={authors.data} voted={marks.data?.voted.has(d.id)} saved={marks.data?.saved.has(d.id)} inTopic={inTopic} first={n === 0} />)}</View>;
}

// ——— the side column ———

export function Panel({ title, children, first }: { title: string; children: ReactNode; first?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={first ? undefined : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 18 }}>
      <SideHead>{title}</SideHead>
      {children}
    </View>
  );
}

/** A title and a small line, for lists beside the feed. */
export function SideStory({ d, rank, note }: { d: Pick<DiscussionSummary, "id" | "title">; rank?: number; note: string }) {
  const { colors } = useTheme();
  return (
    <Link href={discussionHref(d.id)} asChild>
      <Pressable accessibilityRole="link" style={{ flexDirection: "row", gap: 12, paddingVertical: 7 }}>
        {({ hovered }: { hovered?: boolean }) => (
          <>
            {rank ? <Text style={{ width: 13, fontFamily: FONT.serif, fontSize: 18, lineHeight: 21, color: colors.inkFaint, opacity: 0.6 }}>{rank}</Text> : null}
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text numberOfLines={3} style={{ fontFamily: FONT.headline, fontSize: 14.5, lineHeight: 19, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }}>{d.title}</Text>
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>{note}</Text>
            </View>
          </>
        )}
      </Pressable>
    </Link>
  );
}

export function JoinButton({ id, name, joined }: { id: string; name: string; joined: boolean }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  const { followTopic } = useDiscussionActions();
  return (
    <Pressable
      disabled={followTopic.isPending}
      accessibilityRole="button"
      accessibilityLabel={joined ? `Leave ${name}` : `Join ${name}`}
      onPress={() => (uid ? followTopic.mutate({ id, on: !joined }) : router.push(joinHref()))}
      style={({ pressed }) => ({ backgroundColor: joined ? colors.sunken : colors.accentWash, paddingHorizontal: 13, paddingVertical: 6, opacity: pressed || followTopic.isPending ? 0.6 : 1 })}
    >
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 16, color: joined ? colors.inkFaint : colors.accentInk }}>{followTopic.isError ? "Try again" : joined ? "Joined" : "Join"}</Text>
    </Pressable>
  );
}

export function TopicJoinRow({ t, joined }: { t: ForumTopic; joined: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 }}>
      <Dot name={t.name} />
      <Link href={topicHref(t.id)} asChild>
        <Pressable accessibilityRole="link" style={{ flex: 1, minWidth: 0 }}>
          {({ hovered }: { hovered?: boolean }) => (
            <>
              <Text numberOfLines={1} style={{ fontFamily: FONT.headline, fontSize: 14.5, lineHeight: 19, color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }}>{t.name}</Text>
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>{t.member_count ? count(t.member_count, "member", "members") : count(t.discussion_count, "discussion", "discussions")}</Text>
            </>
          )}
        </Pressable>
      </Link>
      <JoinButton id={t.id} name={t.name} joined={joined} />
    </View>
  );
}

export function HouseRules({ first }: { first?: boolean }) {
  const { colors } = useTheme();
  return (
    <Panel title="House rules" first={first}>
      <Text style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20.5, color: colors.inkSoft }}>Disagree with ideas, not people. Every view on Khalistan, politics and Sikhi is welcome. Threats, hate and personal details are not. Every post is checked before it appears.</Text>
    </Panel>
  );
}

/** What is lively now, only when enough different people are taking part, and topics to join. */
export function HomeSide() {
  const { uid } = useSession();
  const trending = useDiscussionList({ listing: "trending", uid, size: 5 });
  const topics = useForumTopics({ limit: 24 });
  const mine = useMyTopics(uid);
  const lively = trending.data && trending.data.items.length >= TRENDING_MIN.discussions ? trending.data.items : [];
  const joined = new Set((mine.data ?? []).map((t) => t.id));
  const join = (topics.data?.items ?? []).filter((t) => !joined.has(t.id)).slice(0, 4);
  return (
    <>
      {lively.length ? <Panel title="Talked about now" first>{lively.map((d, n) => <SideStory key={d.id} d={d} rank={n + 1} note={`${count(d.people_48h, "person", "people")} talking`} />)}</Panel> : null}
      {join.length ? <Panel title="Topics to join" first={!lively.length}>{join.map((t) => <TopicJoinRow key={t.id} t={t} joined={false} />)}</Panel> : null}
      <HouseRules first={!lively.length && !join.length} />
    </>
  );
}
