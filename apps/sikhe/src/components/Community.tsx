/**
 * The Discussions pages: a side bar on the left with places and subjects, and
 * discussions as cards. Headlines are in Sikhe's serif; what members write is
 * in the plain face, so the paper's words and theirs never look alike. Votes, polls, stories and replies wait inside each one.
 */
import { Ionicons } from "@expo/vector-icons";
import { Link, router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { ago, authorName, CATEGORIES, categoryName, messageOf, useAuthors, useDiscussionActions, useDiscussionList, useMyTopics, useMyVotes, useSession, type DiscussionSummary, type ForumTopic, type Poll, type PublicProfile } from "@/lib/discussions";
import { joinHref } from "@/lib/signin";
import { discussionsMode } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";
import { discussionHref, FORUM_RADIUS } from "./Discussions";
import { ALL_TOPICS, articleImage, count, ForumSearch, MoreLink, topicHref } from "./Forum";
import { articleHref, Thumb } from "./Magazine";
import { Avatar } from "./Avatar";
import { useEditionsOn, useWeek } from "@/lib/api";
import { KIND_WORDS, pageHref, pageKind, storyKey } from "@/lib/pages";
import { Screen } from "./Screen";
import { Text } from "./Text";
import { ErrorState, Loading, type IconName } from "./ui";

/** A topic's name, as a quiet link. */
export function TopicTag({ id, name }: { id: string | null; name: string }) {
  const { colors } = useTheme();
  const tag = (hovered?: boolean) => <Text numberOfLines={1} style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 17, color: colors.accentInk, textDecorationLine: hovered ? "underline" : "none" }}>{name}</Text>;
  return id ? <Link href={topicHref(id)} asChild><Pressable accessibilityRole="link" hitSlop={6}>{({ hovered }: { hovered?: boolean }) => tag(hovered)}</Pressable></Link> : tag();
}

export { Avatar };

// ——— the page ———

export function useColumns() {
  const { width } = useWindowDimensions();
  return { three: width >= 1100, side: width >= 780, narrow: width < 780 };
}

export type Place = "home" | "popular" | "news" | "new" | "mine" | "saved" | "topics";
const PLACES: { key: Place; label: string; icon: IconName; href: Href; own?: boolean }[] = [
  { key: "home", label: "Home", icon: "home-outline", href: "/discussions" },
  { key: "popular", label: "Popular", icon: "trending-up-outline", href: "/discussions?tab=popular" as Href },
  { key: "news", label: "This week's news", icon: "newspaper-outline", href: "/discussions?tab=news" as Href },
  { key: "new", label: "New", icon: "time-outline", href: "/discussions?tab=new" as Href },
  { key: "mine", label: "From your topics", icon: "people-outline", href: "/discussions?tab=mine" as Href, own: true },
  { key: "saved", label: "Saved", icon: "bookmark-outline", href: "/discussions?tab=saved" as Href, own: true },
];

/** The white card everything in Discussions sits on. */
export function useCard() {
  const { colors, dark } = useTheme();
  return { backgroundColor: dark ? colors.sunken : "#FFFFFF", borderWidth: 1, borderColor: colors.line, borderRadius: FORUM_RADIUS };
}

type TopicRef = Pick<ForumTopic, "id" | "name" | "category">;

/** Every Discussions page: the search, the side bar, the page itself, and sometimes a second column. */
export function CommunityPage({ place, topic, right, children, query, onQuery }: { place?: Place; topic?: TopicRef; right?: ReactNode; children: ReactNode; query?: string; onQuery?: (q: string) => void }) {
  const { three, side } = useColumns();
  const [own, setOwn] = useState("");
  const text = query ?? own;
  return (
    <Screen masthead>
      <View style={{ gap: side ? 24 : 20 }}>
        <ForumSearch value={text} onChange={onQuery ?? setOwn} placeholder="Search discussions and topics" onSubmit={onQuery ? undefined : () => own.trim().length >= 2 && router.push(`/discussions?q=${encodeURIComponent(own.trim())}` as Href)} />
        <View style={{ flexDirection: side ? "row" : "column", gap: side ? 32 : 28, alignItems: side ? "flex-start" : "stretch" }}>
          {side ? <Sidebar place={place} topic={topic} /> : null}
          <View style={side ? { flex: 1, minWidth: 0, gap: 36 } : { gap: 32 }}>
            {children}
            {!three && right ? <View style={{ gap: 30 }}>{right}</View> : null}
          </View>
          {three && right ? <View style={{ width: 236, gap: 30 }}>{right}</View> : null}
        </View>
      </View>
    </Screen>
  );
}

function SideRow({ label, href, on, icon, fresh }: { label: string; href: Href; on?: boolean; icon?: IconName; fresh?: number }) {
  const { colors } = useTheme();
  // The look sits on an inner view: a Link drops styles that depend on hovering.
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" accessibilityState={{ selected: !!on }}>
        {({ hovered }: { hovered?: boolean }) => (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, paddingVertical: icon ? 9 : 6.5, borderRadius: FORUM_RADIUS, backgroundColor: on ? colors.accentWash : hovered ? colors.sunken : "transparent" }}>
            {icon ? <Ionicons name={icon} size={17} color={on ? colors.accentInk : colors.inkFaint} /> : null}
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: on ? FONT.sansBold : FONT.sansMedium, fontSize: 14.5, lineHeight: 20, color: on ? colors.accentInk : colors.inkSoft }}>{label}</Text>
            {fresh ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 16, color: colors.accentInk }}>{fresh} new</Text> : null}
          </View>
        )}
      </Pressable>
    </Link>
  );
}

function SideHead({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 16.5, lineHeight: 22, color: colors.ink, paddingBottom: 6 }}>{children}</Text>;
}

/** The filled button that starts a discussion, under the topic being read if there is one. */
export function StartButton({ topic }: { topic?: Pick<ForumTopic, "name" | "category"> }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(startHref(uid, topic))} style={({ pressed }) => ({ backgroundColor: colors.accent, paddingVertical: 11, paddingHorizontal: 18, borderRadius: FORUM_RADIUS, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 7, opacity: pressed ? 0.85 : 1 })}>
      <Ionicons name="add" size={17} color={colors.onAccent} />
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 14, lineHeight: 19, color: colors.onAccent }}>Start a discussion</Text>
    </Pressable>
  );
}
const startHref = (uid: string | null, topic?: Pick<ForumTopic, "name" | "category">): Href =>
  !uid ? joinHref(topic ? `/discussions/new?topic=${encodeURIComponent(topic.name)}&category=${topic.category}` : "/discussions/new") : topic ? { pathname: "/discussions/new", params: { topic: topic.name, category: topic.category } } : "/discussions/new";

function Sidebar({ place, topic }: { place?: Place; topic?: TopicRef }) {
  const { colors } = useTheme();
  const { uid } = useSession();
  const mine = useMyTopics(uid);
  const head = (words: string) => <Text accessibilityRole="header" style={{ fontFamily: FONT.sansBold, fontSize: 12.5, lineHeight: 17, color: colors.inkFaint, paddingHorizontal: 12, paddingBottom: 5 }}>{words}</Text>;
  return (
    <View style={{ width: 208, gap: 22 }}>
      <View style={{ gap: 12 }}>
        <StartButton topic={topic} />
        <View style={{ gap: 2 }}>
          {PLACES.filter((p) => uid || !p.own).map((p) => <SideRow key={p.key} label={p.label} icon={p.icon} href={p.href} on={p.key === place} />)}
        </View>
      </View>
      {mine.data?.length ? (
        <View>
          {head("Your topics")}
          {mine.data.slice(0, 10).map((t) => <SideRow key={t.id} label={t.name} href={topicHref(t.id)} on={t.id === topic?.id} fresh={t.id === topic?.id ? 0 : t.fresh} />)}
        </View>
      ) : null}
      <View>
        {head("Browse")}
        {CATEGORIES.map((c) => <SideRow key={c.slug} label={c.name} href={`/discussions/topics?subject=${c.slug}` as Href} />)}
        <SideRow label="All topics" href={ALL_TOPICS} on={place === "topics"} />
      </View>
      <View style={{ paddingHorizontal: 12 }}><HouseRules /></View>
    </View>
  );
}

/** Words over a thin rule, the chosen one marked. */
export function FeedTabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{ flexGrow: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }} contentContainerStyle={{ gap: 26 }}>
      {tabs.map((t) => (
        <Pressable key={t.key} onPress={() => onChange(t.key)} accessibilityRole="tab" accessibilityState={{ selected: t.key === value }} hitSlop={6} style={{ borderBottomWidth: 2, borderBottomColor: t.key === value ? colors.ink : "transparent", paddingBottom: 11 }}>
          {({ hovered }: { hovered?: boolean }) => <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13.5, lineHeight: 18, color: t.key === value || hovered ? colors.ink : colors.inkFaint }}>{t.label}</Text>}
        </Pressable>
      ))}
    </ScrollView>
  );
}

// ——— posts ———

/** An arrow and the count, a button for anyone signed in. */
export function Upvote({ score, on, onPress, label }: { score: number; on?: boolean; onPress: () => void; label: string }) {
  return <IconAction icon={on ? "arrow-up-circle" : "arrow-up"} label={String(score)} on={on} onPress={onPress} says={`${on ? "Take back your upvote on" : "Upvote"} ${label}, ${score}`} />;
}

export function IconAction({ icon, label, on, onPress, says }: { icon: IconName; label: string; on?: boolean; onPress: () => void; says?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={says ?? label} accessibilityState={{ selected: !!on }} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {({ hovered }: { hovered?: boolean }) => (
        <>
          <Ionicons name={icon} size={16} color={on || hovered ? colors.accentInk : colors.inkFaint} />
          <Text style={{ fontFamily: on ? FONT.sansBold : FONT.sansMedium, fontSize: 13.5, lineHeight: 18, color: on || hovered ? colors.accentInk : colors.inkSoft }}>{label}</Text>
        </>
      )}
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
          } else await Share.share({ message: `${title}\nhttps://sikhe.org/discussions/${id}` });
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
  const words = KIND_WORDS[pageKind(articleKey)];
  return (
    <Link href={pageHref(articleKey)} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`${words.read}: ${article.headline}`} style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.line, borderRadius: FORUM_RADIUS, overflow: "hidden" }}>
        {({ hovered }: { hovered?: boolean }) => (
          <>
            {image ? <Thumb image={image} width={112} aspect={1.35} /> : null}
            <View style={{ flex: 1, minWidth: 0, gap: 3, paddingHorizontal: 13, paddingVertical: 9 }}>
              {same ? null : <Text numberOfLines={2} style={{ fontFamily: FONT.headline, fontSize: 14.5, lineHeight: 19, color: colors.ink }}>{article.headline}</Text>}
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>Sikhe  ·  <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, color: colors.accentInk, textDecorationLine: hovered ? "underline" : "none" }}>{words.read} ›</Text></Text>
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
            style={({ hovered }: { hovered?: boolean }) => ({ borderWidth: 1, borderRadius: FORUM_RADIUS, overflow: "hidden", borderColor: hovered && !closed ? colors.accentInk : colors.line, minHeight: 36, justifyContent: "center" })}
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

/** The server sends a post's first 280 characters, which can stop inside a word. */
const wholeWords = (t: string) => (t.length < 280 ? t : `${t.replace(/\s+\S*$/, "")}…`);

/** One discussion as a card: who asked, the question, and what people did with it. */
function Post({ d, authors, voted, saved, inTopic }: { d: DiscussionSummary; authors?: Map<string, PublicProfile>; voted?: boolean; saved?: boolean; inTopic?: boolean }) {
  const { colors } = useTheme();
  const { narrow } = useColumns();
  const { uid } = useSession();
  const actions = useDiscussionActions();
  const card = useCard();
  const [error, setError] = useState<string | null>(null);
  const author = d.author_id ? authors?.get(d.author_id) : undefined;
  const name = authorName(author, d.author_id);
  const act = async (f: () => Promise<unknown>) => {
    if (!uid) return router.push(joinHref());
    try {
      await f();
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const small = { fontFamily: FONT.sansMedium, fontSize: 13, lineHeight: 18, color: colors.inkFaint };
  const note = [ago(d.created_at), d.pinned ? "Pinned" : null, d.poll ? "Poll" : null, d.locked ? "Locked" : null].filter(Boolean).join("  ·  ");
  const about = d.article && d.article_key && !d.article.headline.startsWith(d.title.trim()) ? d.article.headline : null;
  return (
    <View style={{ ...card, flexGrow: 1, gap: 14, padding: narrow ? 16 : 20 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
        <Avatar name={name} picture={author?.avatar_url} size={26} />
        <Text numberOfLines={1} style={{ ...small, flexShrink: 1 }}><Text style={{ fontFamily: FONT.sansBold, fontSize: 13, color: colors.ink }}>{name}</Text>{`\u00a0\u00a0${note}`}</Text>
        {inTopic ? null : <View style={{ marginLeft: "auto", flexShrink: 1, paddingLeft: 8 }}><TopicTag id={d.topic_id} name={d.topic_name ?? categoryName(d.category)} /></View>}
      </View>
      <Link href={discussionHref(d.id)} asChild>
        <Pressable accessibilityRole="link" style={{ flexGrow: 1, gap: 6 }}>
          {({ hovered }: { hovered?: boolean }) => (
            <>
              <Text style={{ fontFamily: FONT.headline, fontSize: narrow ? 18.5 : 21, lineHeight: narrow ? 24.5 : 27.5, letterSpacing: -0.15, color: hovered ? colors.accentInk : colors.ink }}>{d.title}</Text>
              {d.excerpt ? <Text numberOfLines={2} style={{ fontFamily: FONT.sans, fontSize: narrow ? 14.5 : 15.5, lineHeight: narrow ? 21.5 : 23, color: colors.inkSoft }}>{wholeWords(d.excerpt)}</Text> : null}
            </>
          )}
        </Pressable>
      </Link>
      {about ? (
        <Link href={pageHref(d.article_key!)} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={`${KIND_WORDS[pageKind(d.article_key!)].read}: ${about}`} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            {({ hovered }: { hovered?: boolean }) => (
              <>
                <Ionicons name="newspaper-outline" size={14} color={colors.inkFaint} />
                <Text numberOfLines={1} style={{ ...small, flex: 1, color: hovered ? colors.accentInk : colors.inkFaint }}>{about}</Text>
              </>
            )}
          </Pressable>
        </Link>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 22 }}>
        <Upvote score={d.score} on={voted} label={d.title} onPress={() => act(() => actions.vote.mutateAsync({ type: "discussion", id: d.id }))} />
        <IconAction icon="chatbubble-outline" label={d.reply_count ? count(d.reply_count, "reply", "replies") : "Reply"} onPress={() => router.push(discussionHref(d.id))} />
        <IconAction icon={saved ? "bookmark" : "bookmark-outline"} label={saved ? "Saved" : "Save"} on={saved} onPress={() => act(() => actions.bookmark.mutateAsync({ id: d.id, on: !saved }))} />
      </View>
      {error ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.danger }}>{error}</Text> : null}
    </View>
  );
}

/** Cards one under another, or two to a row. */
export function Cards({ items, pairs, inTopic }: { items: DiscussionSummary[]; pairs?: boolean; inTopic?: boolean }) {
  const { uid } = useSession();
  const authors = useAuthors(items.map((d) => d.author_id));
  const marks = useMyVotes(uid);
  const two = pairs && items.length > 1;
  return <Pairs two={!!two}>{items.map((d) => <Post key={d.id} d={d} authors={authors.data} voted={marks.data?.voted.has(d.id)} saved={marks.data?.saved.has(d.id)} inTopic={inTopic} />)}</Pairs>;
}

function Pairs({ two, children }: { two: boolean; children: ReactNode[] }) {
  if (!two) return <View style={{ gap: 12 }}>{children}</View>;
  const rows = Array.from({ length: Math.ceil(children.length / 2) }, (_, n) => children.slice(n * 2, n * 2 + 2));
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r, n) => <View key={n} style={{ flexDirection: "row", gap: 12 }}>{r.map((c, i) => <View key={i} style={{ flex: 1, minWidth: 0 }}>{c}</View>)}</View>)}
    </View>
  );
}

/** A section of the Discussions home. */
export function Section({ title, note, link, href, children }: { title: string; note?: string; link?: string; href?: Href; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 16 }}>
        <View style={{ flexShrink: 1 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 22, lineHeight: 29, color: colors.ink }}>{title}</Text>
          {note ? <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.inkFaint }}>{note}</Text> : null}
        </View>
        {link && href ? <MoreLink label={link} onPress={() => router.push(href)} /> : null}
      </View>
      {children}
    </View>
  );
}

/** This week's stories nobody is discussing yet, each a way to begin. */
export function StoriesToDiscuss({ taken, max, pairs }: { taken: Set<string>; max: number; pairs?: boolean }) {
  const { colors } = useTheme();
  const card = useCard();
  const week = useWeek();
  const issues = useEditionsOn([...new Set((week.data?.stories ?? []).map((s) => s.date))]);
  const stories = (week.data?.stories ?? []).flatMap((s) => {
    const a = issues.editions.find((e) => e.date === s.date)?.articles.find((x) => x.slug === s.slug);
    return a && !taken.has(storyKey(s.date, s.slug)) ? [{ ...s, kicker: a.kicker, headline: a.headline }] : [];
  }).slice(0, max);
  if (!stories.length) return null;
  return (
    <Pairs two={!!pairs && stories.length > 1}>
      {stories.map((s) => (
        <Link key={s.slug} href={articleHref(s.date, s.slug)} asChild>
          <Pressable accessibilityRole="link" style={{ ...card, flexGrow: 1, padding: 18, gap: 10, justifyContent: "space-between" }}>
            {({ hovered }: { hovered?: boolean }) => (
              <>
                <Text style={{ fontFamily: FONT.headline, fontSize: 17.5, lineHeight: 23.5, color: hovered ? colors.accentInk : colors.ink }}>{s.headline}</Text>
                <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, lineHeight: 18, color: colors.inkFaint }}>{s.kicker}  ·  <Text style={{ fontFamily: FONT.sansBold, fontSize: 13, color: colors.accentInk }}>Read it and start the discussion ›</Text></Text>
              </>
            )}
          </Pressable>
        </Link>
      ))}
    </Pairs>
  );
}

/** A page of posts, with its own loading, error and empty words. */
export function Feed({ q, empty, inTopic }: { q: ReturnType<typeof useDiscussionList>; empty: string; inTopic?: boolean }) {
  const items = q.data?.items ?? [];
  if (q.isPending) return <Loading label="Opening discussions…" />;
  if (q.error) return <ErrorState message="Discussions couldn't be loaded." onRetry={() => q.refetch()} />;
  if (!items.length) return <Text variant="small" color="inkFaint" style={{ paddingVertical: SPACE.xl }}>{empty}</Text>;
  return <Cards items={items} inTopic={inTopic} />;
}

// ——— the side column ———

export function Panel({ title, children, first }: { title: string; children: ReactNode; first?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={first ? undefined : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 22 }}>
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
      style={({ pressed }) => ({ backgroundColor: joined ? colors.sunken : colors.accentWash, paddingHorizontal: 13, paddingVertical: 6, borderRadius: FORUM_RADIUS, opacity: pressed || followTopic.isPending ? 0.6 : 1 })}
    >
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 16, color: joined ? colors.inkFaint : colors.accentInk }}>{followTopic.isError ? "Try again" : joined ? "Joined" : "Join"}</Text>
    </Pressable>
  );
}

export function TopicJoinRow({ t, joined }: { t: ForumTopic; joined: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 }}>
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

export function HouseRules() {
  const { colors } = useTheme();
  return (
    <Panel title="House rules" first>
      <Text style={{ fontFamily: FONT.serif, fontSize: 13.5, lineHeight: 20, color: colors.inkSoft }}>Disagree with ideas, not people. Every view on Khalistan, politics and Sikhi is welcome. Threats, hate and personal details are not. Every post is checked before it appears.{discussionsMode === "beta" ? " For now, only invited members can post." : ""}</Text>
    </Panel>
  );
}
