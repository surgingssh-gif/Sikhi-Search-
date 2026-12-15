import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { EditionNote } from "@/components/BriefingCard";
import { Screen } from "@/components/Screen";
import { DeskGrid, DeskHead, LatestColumn, NewsLead, NewsRows } from "@/components/NewsDesk";
import { Text } from "@/components/Text";
import { Chip, ErrorState, Loading } from "@/components/ui";
import { friendlyError, localDate, useNews, type NewsItem } from "@/lib/api";
import { useArea } from "@/lib/area";
import { NEWS_SECTIONS, nearSection } from "@/lib/stories";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE, WIDE } from "@/theme/tokens";

/** How many stories a section's list shows before "Show more", and how many more each tap. */
const PAGE = 15;
/** The sections that get a desk of their own under the front, in this order. */
const DESKS = ["rights", "justice", "punjab", "achievement", "seva", "celebration", "heritage", "youth", "community"];
/** Stories in each desk, and headlines in the Latest column. */
const PER_DESK = 3;
const LATEST = 6;

function MapButton() {
  const { colors } = useTheme();
  return (
    <Link href="/map" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Story map"
        hitSlop={8}
        style={StyleSheet.flatten([styles.mapButton, { borderColor: colors.line }])}
      >
        <Ionicons name="map-outline" size={14} color={colors.ink} />
        <Text variant="meta" color="ink" style={styles.pillText}>
          Map
        </Text>
      </Pressable>
    </Link>
  );
}

/** "Today", "Yesterday" or "Saturday, Nov 7", for grouping the newest stories by day. */
function dayLabel(iso: string | null): string {
  if (!iso) return "Earlier";
  const d = new Date(iso);
  const today = localDate();
  const day = localDate(d);
  if (day === today) return "Today";
  if (day === localDate(new Date(Date.now() - 86_400_000))) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

/** A section's stories in one column of rows. The newest-first section is split by day. */
function River({ items, byDay }: { items: NewsItem[]; byDay: boolean }) {
  const groups: { day: string; items: NewsItem[] }[] = [];
  if (byDay) {
    for (const item of items) {
      const day = dayLabel(item.publishedAt);
      const last = groups.at(-1);
      if (last?.day === day) last.items.push(item);
      else groups.push({ day, items: [item] });
    }
  } else {
    // Ranked sections keep their order, split into this week and earlier, so older stories are plainly older.
    const week = (i: NewsItem) => !i.publishedAt || Date.now() - new Date(i.publishedAt).getTime() < 7 * 86_400_000;
    const thisWeek = items.filter(week);
    const earlier = items.filter((i) => !week(i));
    if (!thisWeek.length || !earlier.length) return <NewsRows items={items} summary={2} />;
    groups.push({ day: "This week", items: thisWeek }, { day: "Earlier", items: earlier });
  }
  return (
    <View style={{ gap: SPACE.xl }}>
      {groups.map((g) => (
        <View key={g.day} style={{ gap: SPACE.xs }}>
          <Text variant="label" color="inkSoft">
            {g.day}
          </Text>
          <NewsRows items={g.items} summary={2} />
        </View>
      ))}
    </View>
  );
}

export default function NewsScreen() {
  const { colors } = useTheme();
  const { data, error, isPending, refetch } = useNews();
  const queryClient = useQueryClient();
  // A topic picked elsewhere, such as the Today page's side column, opens here.
  const params = useLocalSearchParams<{ section?: string }>();
  const [sectionId, setSectionId] = useState(params.section ?? "top");
  useEffect(() => {
    if (params.section) setSectionId(params.section);
  }, [params.section]);
  const [shown, setShown] = useState(PAGE);
  const [refreshing, setRefreshing] = useState(false);

  // With an area chosen, "Near you" comes right after the top stories and the good news.
  const { area } = useArea();
  const allSections = area ? [...NEWS_SECTIONS.slice(0, 2), nearSection(area), ...NEWS_SECTIONS.slice(2)] : NEWS_SECTIONS;
  // A chip with nothing behind it goes nowhere, so a section with no stories today has none.
  const sections = useMemo(() => (data ? allSections.filter((s) => s.id === "top" || s.stories(data.items).length > 0) : allSections), [data, area]);
  const section = sections.find((s) => s.id === sectionId) ?? sections[0]!;
  // The newest-first sections keep strict order, split by day.
  const latest = sectionId === "latest";
  const stories = data ? section.stories(data.items) : [];
  const wide = useWindowDimensions().width >= WIDE;
  const top = sectionId === "top";

  // The front of Top stories: the lead and three more under it, the newest headlines beside them,
  // then a desk for each section with its best stories not already shown above.
  // Other sections list their stories, with the newest headlines beside them.
  const used = new Set<string>();
  const take = (list: NewsItem[], n: number) => {
    const out = list.filter((i) => !used.has(i.id)).slice(0, n);
    out.forEach((i) => used.add(i.id));
    return out;
  };
  const lead = top ? take(stories, 1)[0] : undefined;
  const underLead = top ? take(stories, 3) : [];
  const all = data ? (sections.find((s) => s.id === "latest")?.stories(data.items) ?? []) : [];
  const latestCol = top ? take(all, LATEST) : latest ? [] : all.slice(0, LATEST);
  const desks =
    top && data
      ? DESKS.map((id) => sections.find((s) => s.id === id))
          .filter((s): s is NonNullable<typeof s> => !!s)
          .map((s) => {
            const list = s.stories(data.items);
            return { section: s, total: list.length, items: take(list, PER_DESK) };
          })
          .filter((d) => d.items.length > 0)
      : [];
  const pick = (id: string) => {
    setSectionId(id);
    setShown(PAGE);
  };
  const latestBeside = latestCol.length > 0 && (
    <View style={{ flex: 1, minWidth: 0, gap: SPACE.xs }}>
      <DeskHead title="Latest" onMore={() => pick("latest")} />
      <LatestColumn items={latestCol} />
    </View>
  );
  const row = wide ? ({ flexDirection: "row", gap: SPACE.xxl + 8, alignItems: "flex-start" } as const) : { gap: SPACE.xl };

  const refresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: ["news"] });
    await queryClient.invalidateQueries({ queryKey: ["briefing"] });
    setRefreshing(false);
  };

  return (
    <Screen masthead refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: SPACE.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SPACE.xl + 4 }} contentContainerStyle={{ gap: SPACE.sm, paddingHorizontal: SPACE.xl - 4 }}>
          {sections.map((s) => (
            <Chip
              key={s.id}
              label={s.label}
              active={s.id === sectionId}
              onPress={() => {
                setSectionId(s.id);
                setShown(PAGE);
              }}
            />
          ))}
          <MapButton />
        </ScrollView>
        {sectionId === "top" ? (
          <EditionNote />
        ) : (
          <Text variant="small" color="inkSoft">
            {section.blurb}
          </Text>
        )}
      </View>

      {isPending ? (
        <Loading label="Gathering the news…" />
      ) : error ? (
        <ErrorState message={friendlyError(error)} onRetry={() => refetch()} />
      ) : !stories.length ? (
        <Text variant="small">No stories in this section right now.</Text>
      ) : (
        <>
          {top ? (
            <>
              <View style={row}>
                <View style={{ flex: 2, minWidth: 0, gap: SPACE.lg }}>
                  {lead && <NewsLead item={lead} />}
                  {underLead.length > 0 && (
                    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.sm }}>
                      <NewsRows items={underLead} summary={2} />
                    </View>
                  )}
                </View>
                {latestBeside}
              </View>
              {desks.length > 0 && (
                <DeskGrid>
                  {desks.map((d) => (
                    <View key={d.section.id} style={{ gap: SPACE.xs }}>
                      <DeskHead title={d.section.label} count={d.total > PER_DESK ? d.total : undefined} onMore={d.total > PER_DESK ? () => pick(d.section.id) : undefined} />
                      <NewsRows items={d.items} size={16} photo={false} kicker={false} />
                    </View>
                  ))}
                </DeskGrid>
              )}
            </>
          ) : (
            <View style={row}>
              <View style={{ flex: 2, minWidth: 0, gap: SPACE.sm }}>
                <River items={stories.slice(0, shown)} byDay={latest} />
                {stories.length > shown && (
                  <Pressable onPress={() => setShown(shown + PAGE)} accessibilityRole="button" style={StyleSheet.flatten([styles.more, { borderColor: colors.ink }])}>
                    <Text variant="meta" color="ink" style={styles.pillText}>
                      Show more stories
                    </Text>
                  </Pressable>
                )}
              </View>
              {wide && latestBeside}
            </View>
          )}
          <Text variant="meta" color="inkFaint">
            From Sikh outlets, Google News and local papers. AI sorts each story into a section and writes its summary from the publisher's own description; on hard news, Sikh outlets' reporting leads. Tap a story for its opening and a link to the full article.
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  mapButton: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, height: 29, borderRadius: 999, borderWidth: 1 },
  pillText: { fontFamily: FONT.sansBold, fontSize: 11, letterSpacing: 0.7, textTransform: "uppercase" },
  more: { alignSelf: "center", marginTop: SPACE.lg, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 999, borderWidth: 1 },
});
