import { HISTORY_EVENTS } from "@ask-sikhi/core/history";
import { matchScore, searchStories } from "@ask-sikhi/core/search";
import { Link, router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { friendlyError, useEditions, useEditionsOn, useSearchIndex, useTopics, useWeek } from "@/lib/api";
import { useFollowed } from "@/lib/topics";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE, WIDE } from "@/theme/tokens";
import { articleHref, clampWords, dayLabel, imageOf, PaperNote, Thumb } from "./Magazine";
import { SearchBox, useDebounced } from "./SearchBox";
import { TextAction } from "./Discussions";
import { Text } from "./Text";
import { TopicPage, TopicRow } from "./Topics";
import { ErrorState, Loading } from "./ui";

/**
 * The week's most important stories as one ranked list, and a search over every article and Sikhe's own history of
 * the Panth. While something is searched, its results take the list's place.
 */

const shortDay = (date: string, year = false) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", ...(year ? { year: "numeric" } : {}) });

/** Searches to start from. */
const TRY = ["Nijjar", "Bill 21", "1984", "Akal Takht"];

/** How many results are shown before "Show more". */
const FIRST = 12;

/** A link that shows whether the pointer is on it. */
function RowLink({ href, children }: { href: Href; children: (hovered: boolean) => ReactNode }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link">{(state) => children(!!(state as { hovered?: boolean }).hovered)}</Pressable>
    </Link>
  );
}

function Headline({ children, size, hovered }: { children: string; size: number; hovered: boolean }) {
  const { colors } = useTheme();
  return <Text style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.28), color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }}>{children}</Text>;
}

function Small({ label, children }: { label?: string; children: string }) {
  const { colors } = useTheme();
  return (
    <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, lineHeight: 16, color: colors.inkFaint }}>
      {label ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 11.5, color: colors.accentInk }}>{`${label}   `}</Text> : null}
      {children}
    </Text>
  );
}

/** The week in one short paragraph. Each sentence opens the story it tells. A phone shows the first sentence, and the rest when asked. */
function WeekBriefing() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [on, setOn] = useState<string | null>(null);
  const { data } = useWeek();
  const [open, setOpen] = useState(false);
  if (!data?.briefing?.length) return null;
  if (width < NARROW) {
    const lines = open ? data.briefing : data.briefing.slice(0, 1);
    return (
      // Set like the stories below it: a thin line, no box.
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md + 2, gap: 6 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.sansBold, fontSize: 12.5, lineHeight: 17, color: colors.accentInk }}>Weekly Briefing</Text>
        <View style={{ gap: SPACE.md }}>
          {lines.map((b) => (
            <Text key={b.slug} accessibilityRole="link" onPress={() => router.push(articleHref(b.date, b.slug))} style={{ fontFamily: FONT.serif, fontSize: 16, lineHeight: 23, color: colors.ink }}>{b.text}</Text>
          ))}
        </View>
        {data.briefing.length > 1 ? (
          <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => setOpen(!open)} hitSlop={8} style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 13.5, lineHeight: 19, color: colors.accentInk }}>{open ? "Show less" : "Read the full briefing ›"}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  const wide = width >= WIDE;
  return (
    <View style={{ borderWidth: 1, borderColor: colors.line, padding: wide ? SPACE.xl : SPACE.lg, gap: wide ? SPACE.xxl : SPACE.sm, flexDirection: wide ? "row" : "column" }}>
      <View style={wide ? { width: 190, gap: 3 } : { gap: 2 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: wide ? 21 : 19, lineHeight: wide ? 27 : 25, color: colors.ink }}>Weekly Briefing</Text>
        <Small>The week at a glance</Small>
      </View>
      <Text style={[{ fontFamily: FONT.serif, fontSize: wide ? 17.5 : 16, lineHeight: wide ? 27 : 25, color: colors.ink }, wide && { flex: 1 }]}>
        {data.briefing.map((b, n) => (
          <Text
            key={b.slug}
            accessibilityRole="link"
            onPress={() => router.push(articleHref(b.date, b.slug))}
            {...(Platform.OS === "web" ? { onMouseEnter: () => setOn(b.slug), onMouseLeave: () => setOn(null) } : {})}
            style={{ fontFamily: FONT.serif, fontSize: wide ? 17.5 : 16, lineHeight: wide ? 27 : 25, color: on === b.slug ? colors.accentInk : colors.ink }}
          >
            {`${n ? " " : ""}${b.text}`}
          </Text>
        ))}
      </Text>
    </View>
  );
}

function WeekList() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const narrow = width < NARROW;
  const week = useWeek();
  const dates = [...new Set((week.data?.stories ?? []).map((s) => s.date))];
  const issues = useEditionsOn(dates);
  if (week.error) return <ErrorState message={friendlyError(week.error)} onRetry={() => week.refetch()} />;
  if (week.isPending || issues.loading) return <Loading label="Opening the week's news…" />;
  const stories = (week.data?.stories ?? []).flatMap((s) => {
    const article = issues.editions.find((e) => e.date === s.date)?.articles.find((a) => a.slug === s.slug);
    return article ? [{ ...s, article, image: imageOf(article) }] : [];
  });
  if (!stories.length) return <Text variant="small" color="inkFaint">The week&apos;s stories are being chosen. Check back in an hour.</Text>;
  const why = (s: (typeof stories)[number], max: number) => s.why ?? clampWords(s.article.dek, max);
  return (
    <View>
      {stories.map((s, n) => (
        <View key={`${s.date}/${s.slug}`} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingVertical: narrow ? SPACE.md + 2 : SPACE.lg }}>
          <RowLink href={articleHref(s.date, s.slug)}>
            {(hovered) => (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: narrow ? SPACE.md : SPACE.xl }}>
                  <Text accessibilityLabel={`Number ${n + 1}`} style={{ fontFamily: FONT.serif, fontSize: narrow ? 19 : 25, lineHeight: narrow ? 22 : 27, width: narrow ? 18 : 28, color: colors.inkFaint }}>{String(n + 1)}</Text>
                  <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                    <Headline size={narrow ? 17 : 18} hovered={hovered}>{s.article.headline}</Headline>
                    {narrow ? null : <Text style={{ fontFamily: FONT.serif, fontSize: 14.5, lineHeight: 21, color: colors.inkSoft, maxWidth: 640 }}>{why(s, 28)}</Text>}
                    <Small label={s.article.kicker}>{dayLabel(s.date)}</Small>
                  </View>
                  {s.image ? <Thumb image={s.image} width={narrow ? 104 : wide ? 160 : 136} aspect={narrow ? 1.33 : 1.65} /> : null}
                </View>
                {/* On a phone the reason runs the full width under the headline and picture, not squeezed between them. */}
                {narrow ? <Text style={{ fontFamily: FONT.serif, fontSize: 14.5, lineHeight: 20.5, color: colors.inkSoft }}>{why(s, 28)}</Text> : null}
              </View>
            )}
          </RowLink>
        </View>
      ))}
    </View>
  );
}

function Results({ query, first }: { query: string; first: string | null }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [count, setCount] = useState(FIRST);
  const index = useSearchIndex();
  if (index.error) return <ErrorState message={friendlyError(index.error)} onRetry={() => index.refetch()} />;
  if (index.isPending) return <Loading label="Searching past news…" />;
  const stories = searchStories(index.data, query);
  const past = HISTORY_EVENTS.map((e) => ({ e, score: matchScore({ date: e.date, headline: e.title, dek: e.summary, labels: [...(e.people ?? []), ...(e.places ?? [])].join(" "), words: e.significance ?? "" }, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => Math.round(b.score) - Math.round(a.score) || b.e.date.localeCompare(a.e.date))
    .slice(0, 5)
    .map((r) => r.e);
  const heading = (title: string) => <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 20, lineHeight: 26, color: colors.ink, marginBottom: SPACE.sm }}>{title}</Text>;
  const row = (key: string, href: Href, title: string, text: string, label: string, day: string) => (
    <View key={key} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingVertical: SPACE.md + 2 }}>
      <RowLink href={href}>
        {(hovered) => (
          <View style={{ gap: 6, maxWidth: 760 }}>
            <Small label={label}>{day}</Small>
            <Headline size={16.5} hovered={hovered}>{title}</Headline>
            <Text numberOfLines={2} style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20, color: colors.inkSoft }}>{text}</Text>
          </View>
        )}
      </RowLink>
    </View>
  );
  const beside = width >= WIDE && stories.length > 0 && past.length > 0;
  return (
    <View style={beside ? { flexDirection: "row", gap: 48 } : { gap: SPACE.xxl }}>
      {stories.length ? (
        <View style={beside ? { flex: 1.7, minWidth: 0 } : undefined}>
          {heading(`${stories.length} ${stories.length === 1 ? "story" : "stories"} in Sikhe`)}
          {stories.slice(0, count).map((s) => row(`${s.date}/${s.slug}`, articleHref(s.date, s.slug), s.headline, s.dek, s.kicker, shortDay(s.date, true)))}
          {stories.length > count ? <View style={{ alignSelf: "flex-start" }}><TextAction label="Show more" onPress={() => setCount(count + FIRST)} /></View> : null}
        </View>
      ) : (
        <Text style={{ fontFamily: FONT.serif, fontSize: 15.5, lineHeight: 23, color: colors.inkSoft }}>
          {`No Sikhe story matches “${query}”. Try fewer words or a name.${first ? ` Our stories go back to ${shortDay(first, true)}.` : ""}`}
        </Text>
      )}
      {past.length ? (
        <View style={beside ? { flex: 1, minWidth: 0 } : undefined}>
          {heading("From Sikh history")}
          {past.map((e) => row(e.id, `/calendar/history/${e.id}` as Href, e.title, e.summary, "", shortDay(e.date, true)))}
        </View>
      ) : null}
    </View>
  );
}

/** The week's stories as four pictures and headlines, for another page. Nothing while there's no list yet. */
export function WeekStories({ title }: { title: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const week = useWeek();
  const issues = useEditionsOn(week.data?.stories.map((s) => s.date) ?? []);
  const stories = (week.data?.stories ?? []).flatMap((s) => {
    const article = issues.editions.find((e) => e.date === s.date)?.articles.find((a) => a.slug === s.slug);
    return article ? [{ ...s, article, image: imageOf(article) }] : [];
  }).slice(0, 4);
  if (!stories.length) return null;
  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink, paddingTop: SPACE.md }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 18, lineHeight: 24, color: colors.ink }}>{title}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: narrow ? "wrap" : "nowrap", gap: narrow ? SPACE.lg : 22 }}>
        {stories.map((s) => (
          <View key={s.slug} style={narrow ? { width: "47%" } : { flex: 1, minWidth: 0 }}>
            <RowLink href={articleHref(s.date, s.slug)}>
              {(hovered) => (
                <View style={{ gap: 6 }}>
                  {s.image ? <Thumb image={s.image} width="100%" aspect={narrow ? 1.6 : 2.2} /> : null}
                  <Headline size={15} hovered={hovered}>{s.article.headline}</Headline>
                  <Small label={s.article.kicker}>{dayLabel(s.date)}</Small>
                </View>
              )}
            </RowLink>
          </View>
        ))}
      </View>
    </View>
  );
}

export function ThisWeek() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const { q, topic, find } = useLocalSearchParams<{ q?: string; topic?: string; /** Set by the search button in the phone's top bar. */ find?: string }>();
  const follows = useFollowed();
  const { data: ongoing } = useTopics();
  const [query, setQuery] = useState(q ?? "");
  const settled = useDebounced(query.trim(), 300);
  const week = useWeek();
  const { data: issues } = useEditions();
  const first = issues?.length ? issues[issues.length - 1]!.date : null;
  // The search is kept in the address, so it can be shared and is still there on coming back from a story.
  useEffect(() => {
    if (Platform.OS === "web" && (q ?? "") !== settled) router.setParams({ q: settled || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what was typed changes the address
  }, [settled]);
  // "This Week" in the menu, or going back, clears or changes the search too.
  useEffect(() => {
    if ((q ?? "") !== settled) setQuery(q ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new address changes what is typed
  }, [q]);
  // Cleared once the cursor is in the field, so the button works again next time.
  useEffect(() => {
    if (find) router.setParams({ find: undefined });
  }, [find]);
  const searching = settled.length >= 2;
  if (topic && !searching) return <TopicPage id={topic} follows={follows} />;
  // Those with the newest developments first.
  const topics = follows.followed ? [...(ongoing ?? [])].sort((a, b) => b.changed.localeCompare(a.changed)) : [];
  const mine = topics.filter((t) => follows.followed?.[t.id]);
  const others = topics.filter((t) => !follows.followed?.[t.id]);
  return (
    <View style={{ gap: SPACE.lg + 2 }}>
      {/* One slim grey bar: the search itself, with a few searches to start from. */}
      <View style={[{ backgroundColor: colors.sunken }, narrow ? { paddingBottom: SPACE.md } : { flexDirection: "row", alignItems: "center", paddingRight: SPACE.lg }]}>
        <View style={narrow ? undefined : { flex: 1, minWidth: 0 }}>
          <SearchBox plain value={query} onChange={setQuery} placeholder="Search past news" label="Search past news" focus={!!find} />
        </View>
        <View style={[{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: SPACE.xs }, narrow && { paddingHorizontal: SPACE.lg }]}>
          {TRY.map((t, n) => (
            <View key={t} style={[{ paddingLeft: n ? SPACE.md : 0, paddingRight: SPACE.md }, n > 0 && { borderLeftWidth: 1, borderLeftColor: colors.line }]}>
              <TextAction label={t} onPress={() => setQuery(t)} />
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: 2 }}>
        <Text level={1} style={{ fontFamily: FONT.serifBold, fontSize: narrow ? 28 : 26, lineHeight: narrow ? 35 : 33, color: colors.ink }}>{searching ? "Past news" : "This Week"}</Text>
        <Text style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20, color: colors.inkSoft }}>
          {searching ? `Everything Sikhe has published${first ? ` since ${shortDay(first)}` : ""}` : `The news that mattered most${week.data ? `, ${shortDay(week.data.from)} to ${shortDay(week.data.to)}` : ""}`}
        </Text>
      </View>
      {searching ? <Results key={settled} query={settled} first={first} /> : (
        <>
          <WeekBriefing />
          <TopicRow title="Following" note="Where the stories you follow stand now." topics={mine} follows={follows} />
          {mine.length ? <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink }} /> : null}
          <WeekList />
          <TopicRow title={mine.length ? "More to follow" : "Ongoing stories"} note={mine.length ? "Other stories we're keeping track of." : "Follow one and it stays at the top of this page."} topics={others} follows={follows} />
        </>
      )}
      <PaperNote />
    </View>
  );
}
