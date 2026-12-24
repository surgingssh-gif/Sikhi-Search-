/**
 * How Discussions are sorted. Nine fixed subjects hold topics, which members
 * create by posting, and every discussion sits under a topic. The front page
 * shows what is trending, the busiest topics, this week's news and the
 * subjects; each topic has its own page; and one page lists them all.
 * Every number here is a real count, and "Trending" only appears when enough
 * different people are taking part.
 */
import { Link, router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { ago, CATEGORIES, categoryName, TRENDING_MIN, useDiscussionList, useForumTopics, type ArticleSnapshot, type DiscussionSummary, type ForumTopic } from "@/lib/discussions";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";
import { discussionHref, TextAction } from "./Discussions";
import { Thumb } from "./Magazine";
import { SearchBox } from "./SearchBox";
import { Text } from "./Text";
import { ErrorState, Loading } from "./ui";

export const topicHref = (id: string) => `/discussions/topic/${id}` as Href;
export const ALL_TOPICS = "/discussions/topics" as Href;

/** What each subject is for, shown while it has no topics of its own yet. */
export const SUBJECT_NOTES: Record<string, string> = {
  sikhi: "Nitnem, amrit, dastaar, learning Gurbani",
  punjab: "Farming, water, elections, life in the pind",
  diaspora: "Immigration, work, studying abroad",
  politics: "Khalistan, human rights, Sikhs in office",
  history: "The Gurus, the Misls, 1984",
  philosophy: "Hukam, haumai, Sikhi and science",
  culture: "Punjabi, music, food, weddings",
  community: "Gurdwaras, camps, seva, mental health",
  general: "Advice, introductions, everything else",
};

export function useForumWidth() {
  const { width } = useWindowDimensions();
  return { wide: width >= 900, narrow: width < NARROW };
}

/** The slim grey search bar, as on This Week. */
export function ForumSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.sunken }}>
      <SearchBox value={value} onChange={onChange} placeholder={placeholder} label={placeholder} plain />
    </View>
  );
}

export function ForumTitle({ title, note, right }: { title: string; note?: string; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: SPACE.md }}>
      <View style={{ flexShrink: 1 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 26, lineHeight: 33, color: colors.ink }}>{title}</Text>
        {note ? <Text style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20, color: colors.inkSoft }}>{note}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Words in a row, the chosen one underlined. */
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.xl, rowGap: SPACE.sm }}>
      {tabs.map((t) => (
        <Pressable key={t.key} onPress={() => onChange(t.key)} accessibilityRole="tab" accessibilityState={{ selected: t.key === value }} hitSlop={6} style={{ borderBottomWidth: 2, borderBottomColor: t.key === value ? colors.ink : "transparent", paddingBottom: 3 }}>
          {({ hovered }: { hovered?: boolean }) => <Text style={{ fontFamily: t.key === value ? FONT.sansBold : FONT.sansMedium, fontSize: 13.5, lineHeight: 18, color: t.key === value || hovered ? colors.ink : colors.inkSoft }}>{t.label}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

export function SectionHead({ title, link, href, onPress }: { title: string; link?: string; href?: Href; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink, paddingTop: SPACE.md, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: SPACE.md }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 18, lineHeight: 24, color: colors.ink, flexShrink: 1 }}>{title}</Text>
      {link ? <MoreLink label={link} onPress={onPress ?? (() => router.push(href!))} /> : null}
    </View>
  );
}

export function MoreLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8}>
      {({ hovered }: { hovered?: boolean }) => <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12.5, lineHeight: 17, color: colors.accentInk, textDecorationLine: hovered ? "underline" : "none" }}>{label} ›</Text>}
    </Pressable>
  );
}

function Meta({ label, children }: { label?: string | null; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, lineHeight: 16, color: colors.inkFaint }}>
      {label ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 11.5, color: colors.accentInk }}>{label}{"  "}</Text> : null}
      {children}
    </Text>
  );
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The story's own picture. Only a file from the paper is ever shown, whatever was sent with the post. */
export const articleImage = (a: ArticleSnapshot | null) => (a?.image && /^\d{4}-\d{2}-\d{2}\/[\w.-]+$/.test(a.image) ? { file: a.image, alt: "" } : null);

function Title({ children, size, hovered, lines = 3 }: { children: string; size: number; hovered: boolean; lines?: number }) {
  const { colors } = useTheme();
  return <Text numberOfLines={lines} style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.27), letterSpacing: -0.1, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }}>{children}</Text>;
}

/** One discussion: a rank or its number of replies on the left, then the question, a line of it, and its topic. */
export function ForumRow({ d, rank, first, inTopic }: { d: DiscussionSummary; rank?: number; first?: boolean; inTopic?: boolean }) {
  const { colors } = useTheme();
  const { narrow } = useForumWidth();
  const image = rank ? null : articleImage(d.article);
  const note = [
    rank ? count(d.reply_count, "reply", "replies") : null,
    rank ? count(d.people_48h, "person", "people") + " talking" : `active ${ago(d.last_activity_at)}`,
    d.article_key ? "From the news" : null,
    d.locked ? "Locked" : null,
  ].filter(Boolean);
  return (
    <Link href={discussionHref(d.id)} asChild>
      <Pressable accessibilityRole="link" style={{ borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingVertical: rank ? 11 : 13 }}>
        {({ hovered }: { hovered?: boolean }) => (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: narrow ? SPACE.md + 2 : 16 }}>
            {rank ? (
              <Text accessibilityLabel={`Number ${rank}`} style={{ fontFamily: FONT.serif, fontSize: 21, lineHeight: 23, width: 20, color: colors.inkFaint }}>{String(rank)}</Text>
            ) : (
              <View style={{ width: narrow ? 40 : 48, alignItems: "center" }}>
                <Text style={{ fontFamily: FONT.serif, fontSize: narrow ? 19 : 22, lineHeight: 24, color: colors.ink }}>{String(d.reply_count)}</Text>
                <Text style={{ fontFamily: FONT.sansMedium, fontSize: 10.5, lineHeight: 14, color: colors.inkFaint }}>{d.reply_count === 1 ? "reply" : "replies"}</Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Title size={narrow ? 16 : 17} hovered={!!hovered}>{d.title}</Title>
              {!rank && !narrow && d.excerpt ? <Text numberOfLines={2} style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20, color: colors.inkSoft, maxWidth: 640 }}>{d.excerpt}</Text> : null}
              <Meta label={d.pinned ? "Pinned" : inTopic ? null : d.topic_name ?? categoryName(d.category)}>{note.join("  ·  ")}</Meta>
            </View>
            {image && !narrow ? <Thumb image={image} width={120} aspect={1.65} /> : null}
          </View>
        )}
      </Pressable>
    </Link>
  );
}

/** A page of a listing, with its own loading, error and empty words. */
export function ForumList({ q, empty, inTopic }: { q: ReturnType<typeof useDiscussionList>; empty: string; inTopic?: boolean }) {
  if (q.isPending) return <Loading label="Opening discussions…" />;
  if (q.error) return <ErrorState message="Discussions couldn't be loaded." onRetry={() => q.refetch()} />;
  if (!q.data.items.length) return <Text variant="small" color="inkFaint" style={{ paddingVertical: SPACE.lg }}>{empty}</Text>;
  return <View>{q.data.items.map((d, n) => <ForumRow key={d.id} d={d} first={n === 0} inTopic={inTopic} />)}</View>;
}

function TopicLine({ t, first, plain }: { t: ForumTopic; first?: boolean; plain?: boolean }) {
  const { colors } = useTheme();
  return (
    <Link href={topicHref(t.id)} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`${t.name}, ${count(t.discussion_count, "discussion", "discussions")}`} style={{ borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingVertical: plain ? 7 : 8.5, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: SPACE.md }}>
        {({ hovered }: { hovered?: boolean }) => (
          <>
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: plain ? FONT.serif : FONT.headline, fontSize: plain ? 14.5 : 15, lineHeight: 20, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }}>{t.name}</Text>
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, lineHeight: 16, color: colors.inkFaint }}>{plain ? String(t.discussion_count) : count(t.discussion_count, "discussion", "discussions")}</Text>
          </>
        )}
      </Pressable>
    </Link>
  );
}

export function TopicLines({ topics, plain }: { topics: ForumTopic[]; plain?: boolean }) {
  return <View>{topics.map((t, n) => <TopicLine key={t.id} t={t} first={n === 0} plain={plain} />)}</View>;
}

/** The four most replied-to stories of the week, each with the paper's own picture. */
function NewsStrip({ items, total, onAll }: { items: DiscussionSummary[]; total: number; onAll: () => void }) {
  const { colors } = useTheme();
  const { wide, narrow } = useForumWidth();
  if (narrow) return (
    <View>
      <SectionHead title="From this week's news" link={total > 4 ? `All ${total}` : undefined} onPress={onAll} />
      <View>{items.map((d, n) => <ForumRow key={d.id} d={d} first={n === 0} />)}</View>
    </View>
  );
  return (
    <View style={{ gap: SPACE.md }}>
      <SectionHead title="From this week's news" link={total > 4 ? `All ${total} stories being discussed` : undefined} onPress={onAll} />
      <View style={{ flexDirection: "row", gap: wide ? 22 : 16 }}>
        {[0, 1, 2, 3].map((n) => {
          const d = items[n];
          if (!d) return <View key={n} style={{ flex: 1 }} />;
          const image = articleImage(d.article);
          return (
            <Link key={d.id} href={discussionHref(d.id)} asChild>
              <Pressable accessibilityRole="link" style={{ flex: 1, minWidth: 0 }}>
                {({ hovered }: { hovered?: boolean }) => (
                  <View style={{ gap: 6 }}>
                    {image ? <Thumb image={image} width={"100%"} aspect={2.2} /> : null}
                    <Title size={15} hovered={!!hovered} lines={4}>{d.title}</Title>
                    <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, lineHeight: 16, color: colors.accentInk }}>{d.reply_count ? `Join ${count(d.reply_count, "reply", "replies")}` : "Be the first to reply"} ›</Text>
                  </View>
                )}
              </Pressable>
            </Link>
          );
        })}
      </View>
    </View>
  );
}

/** The nine subjects, each with its busiest topics, or what it's for while it has none. */
export function Subjects({ topics, linked = true }: { topics: ForumTopic[]; linked?: boolean }) {
  const { colors } = useTheme();
  const { wide, narrow } = useForumWidth();
  const cols = wide ? 3 : narrow ? 1 : 2;
  return (
    <View>
      <SectionHead title={linked ? "Browse by subject" : "What we'll talk about"} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -SPACE.lg }}>
        {CATEGORIES.map((c, n) => {
          const names = topics.filter((t) => t.category === c.slug).slice(0, 4).map((t) => t.name);
          const body = (hovered: boolean) => (
            <View style={{ borderTopWidth: n >= cols ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.line, paddingVertical: 11, gap: 2, height: "100%" }}>
              <Title size={15.5} hovered={hovered}>{c.name}</Title>
              <Text style={{ fontFamily: FONT.serif, fontSize: 13.5, lineHeight: 20, color: colors.inkSoft }}>{names.length ? names.join(", ") : SUBJECT_NOTES[c.slug]}</Text>
            </View>
          );
          const style = { width: `${100 / cols}%` as `${number}%`, paddingHorizontal: SPACE.lg };
          return linked ? (
            <Link key={c.slug} href={`/discussions/topics?subject=${c.slug}` as Href} asChild>
              <Pressable accessibilityRole="link" style={style}>{({ hovered }: { hovered?: boolean }) => body(!!hovered)}</Pressable>
            </Link>
          ) : <View key={c.slug} style={style}>{body(false)}</View>;
        })}
      </View>
    </View>
  );
}

/** The front: trending beside the busiest topics, then this week's news, then the subjects. */
export function ForumFront({ uid, onNews, onNew }: { uid: string | null; onNews: () => void; onNew: () => void }) {
  const { wide } = useForumWidth();
  const trending = useDiscussionList({ listing: "trending", uid, size: 8 });
  const enough = (trending.data?.items.length ?? 0) >= TRENDING_MIN.discussions;
  const latest = useDiscussionList({ listing: "latest", uid, size: 8, enabled: !trending.isPending && !enough });
  const pinned = useDiscussionList({ listing: "latest", uid, size: 3 });
  const news = useDiscussionList({ listing: "news", uid, size: 4 });
  const topics = useForumTopics({});
  const all = topics.data?.items ?? [];
  const list = enough ? trending : latest;
  const onTop = (pinned.data?.items ?? []).filter((d) => d.pinned);
  return (
    <View style={{ gap: 26 }}>
      <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 36 : 26, alignItems: wide ? "flex-start" : "stretch" }}>
        <View style={wide ? { flex: 2, minWidth: 0 } : undefined}>
          {onTop.map((d) => <ForumRow key={d.id} d={d} first />)}
          <SectionHead title={enough || trending.isPending ? "Trending now" : "Latest"} />
          {enough ? (
            <View>{trending.data!.items.map((d, n) => <ForumRow key={d.id} d={d} rank={n + 1} first={n === 0} />)}</View>
          ) : (
            <ForumList q={trending.error ? trending : list} empty="Nobody has started a discussion yet. Yours could be the first." />
          )}
          {(list.data?.total ?? 0) > 8 ? <MoreLink label="See everything new" onPress={onNew} /> : null}
        </View>
        {all.length ? (
          <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>
            <SectionHead title="Popular topics" link={all.length > 9 ? `All ${topics.data!.total} topics` : undefined} href={ALL_TOPICS} />
            <TopicLines topics={all.slice(0, wide ? 11 : 6)} />
          </View>
        ) : null}
      </View>
      {news.data?.items.length ? <NewsStrip items={news.data.items} total={news.data.total} onAll={onNews} /> : null}
      <Subjects topics={all} />
    </View>
  );
}

const PAGE = 20;

export function Pager({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.ceil(total / PAGE);
  if (pages <= 1) return null;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: SPACE.md }}>
      <TextAction label="‹ Previous" disabled={page === 0} onPress={() => onPage(page - 1)} />
      <Text variant="meta" color="inkFaint">Page {page + 1} of {pages}</Text>
      <TextAction label="Next ›" disabled={page + 1 >= pages} onPress={() => onPage(page + 1)} />
    </View>
  );
}
