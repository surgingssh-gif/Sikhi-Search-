/**
 * The shared pieces of Discussions: headings, tabs and lists of topics. Nine
 * fixed subjects hold topics, which members create by posting, and every
 * discussion sits under a topic. The feed itself is in Community.tsx.
 */
import { Link, router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { CATEGORIES, type ArticleSnapshot, type ForumTopic } from "@/lib/discussions";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";
import { FORUM_RADIUS, TextAction } from "./Discussions";
import { SearchBox } from "./SearchBox";
import { Text } from "./Text";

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
export function ForumSearch({ value, onChange, placeholder, onSubmit }: { value: string; onChange: (v: string) => void; placeholder: string; onSubmit?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.sunken, borderRadius: FORUM_RADIUS }}>
      <SearchBox value={value} onChange={onChange} placeholder={placeholder} label={placeholder} plain onSubmit={onSubmit} />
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

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The story's own picture. Only a file from the paper is ever shown, whatever was sent with the post. */
export const articleImage = (a: ArticleSnapshot | null) => (a?.image && /^\d{4}-\d{2}-\d{2}\/[\w.-]+$/.test(a.image) ? { file: a.image, alt: "" } : null);

export function Title({ children, size, hovered, lines = 3 }: { children: string; size: number; hovered: boolean; lines?: number }) {
  const { colors } = useTheme();
  return <Text numberOfLines={lines} style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.27), letterSpacing: -0.1, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }}>{children}</Text>;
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
