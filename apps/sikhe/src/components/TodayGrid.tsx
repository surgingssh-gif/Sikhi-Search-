import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { editionFileUrl, useNews, type Edition, type EditionArticle, type EditionBrief } from "@/lib/api";
import { usePreview } from "@/lib/preview";
import { NEWS_SECTIONS, openStory, timeAgo, type Story } from "@/lib/stories";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";
import { articleHref } from "./Magazine";
import { decode } from "./NewsDesk";
import { cleanTitle, kickerOf, outletName } from "./StoryCard";
import { Text } from "./Text";

/** One card's worth of a story, whichever kind it is: the paper's own article, a brief, or a report from the feed. */
interface Tile {
  key: string;
  kicker: string;
  title: string;
  foot: string;
  image: string | null;
  href?: Href;
  onPress?: () => void;
}

const fromArticle = (edition: Edition, a: EditionArticle): Tile => ({
  key: a.slug,
  kicker: a.kicker,
  title: a.headline,
  foot: `By Sikhe  ·  ${a.readMinutes} min read`,
  // Our illustration, else the map, else the publisher's own photo.
  image: a.art ? editionFileUrl(a.art.file) : a.map ? editionFileUrl(a.map.file) : (a.sources.find((s) => s.image)?.image ?? null),
  href: articleHref(edition.date, a.slug),
});

const fromBrief = (b: EditionBrief): Tile => ({
  key: b.source.id,
  kicker: b.kicker,
  title: b.headline,
  foot: outletName(b.source.outlet),
  image: b.source.image ?? null,
  onPress: () => openStory(b.source),
});

const fromStory = (s: Story, preview: (s: Story) => void): Tile => ({
  key: s.id,
  kicker: kickerOf(s),
  title: decode(cleanTitle(s.title)),
  foot: [outletName(s.source), s.publishedAt ? timeAgo(s.publishedAt) : ""].filter(Boolean).join("  ·  "),
  image: s.image,
  onPress: () => preview(s),
});

/** A photo that leaves itself out if it won't load. */
function Photo({ uri, style }: { uri: string | null; style: object }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!uri || failed) return null;
  return <Image source={uri} style={[{ backgroundColor: colors.sunken }, style]} contentFit="cover" transition={200} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />;
}

/** The rounded card every story sits in. */
function Card({ tile, children }: { tile: Tile; children: ReactNode }) {
  const { dark } = useTheme();
  // Hover is tracked here, so the card can lift a little under the pointer.
  const [hovered, setHovered] = useState(false);
  const card = (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={tile.title}
      onPress={tile.href ? () => router.push(tile.href!) : tile.onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={StyleSheet.flatten([
        styles.card,
        {
          backgroundColor: dark ? "#1C1C1E" : "#FFFFFF",
          shadowOpacity: dark ? 0 : hovered ? 0.1 : 0.05,
          transform: [{ translateY: hovered ? -2 : 0 }],
        },
      ])}
    >
      {children}
    </Pressable>
  );
  return card;
}

function Kicker({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text numberOfLines={1} style={{ fontFamily: FONT.sansBold, fontSize: 11, letterSpacing: 0.4, textTransform: "uppercase", color: colors.accentInk, opacity: 0.9 }}>
      {text}
    </Text>
  );
}

function Foot({ text }: { text: string }) {
  return (
    <Text variant="meta" color="inkFaint" numberOfLines={1} style={{ marginTop: "auto", paddingTop: SPACE.sm }}>
      {text}
    </Text>
  );
}

/** A big card: the picture across the top, then the headline. */
function BigCard({ tile }: { tile: Tile }) {
  const { colors } = useTheme();
  return (
    <Card tile={tile}>
      <Photo uri={tile.image} style={{ width: "100%", aspectRatio: 16 / 10 }} />
      <View style={styles.cardText}>
        <Kicker text={tile.kicker} />
        <Text style={{ fontFamily: FONT.sansBold, fontSize: 19, lineHeight: 24.5, letterSpacing: -0.3, color: colors.ink }} numberOfLines={4}>
          {tile.title}
        </Text>
        <Foot text={tile.foot} />
      </View>
    </Card>
  );
}

/** A small card: the headline, with a square photo beside it. */
function SmallCard({ tile }: { tile: Tile }) {
  const { colors } = useTheme();
  return (
    <Card tile={tile}>
      <View style={{ flex: 1, flexDirection: "row", gap: SPACE.lg, padding: 18 }}>
        <View style={{ flex: 1, gap: 5 }}>
          <Kicker text={tile.kicker} />
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 15.5, lineHeight: 20.5, letterSpacing: -0.2, color: colors.ink }} numberOfLines={4}>
            {tile.title}
          </Text>
          <Foot text={tile.foot} />
        </View>
        <Photo uri={tile.image} style={{ width: 96, height: 96, borderRadius: 12 }} />
      </View>
    </Card>
  );
}

/** Cards in rows of `per`, each row as tall as its tallest card. */
function Rows({ tiles, per, big = false }: { tiles: Tile[]; per: number; big?: boolean }) {
  const rows: Tile[][] = [];
  for (let i = 0; i < tiles.length; i += per) rows.push(tiles.slice(i, i + per));
  return (
    <View style={{ gap: GAP }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap: GAP, alignItems: "stretch" }}>
          {row.map((t) => (
            <View key={t.key} style={{ flex: 1, minWidth: 0 }}>
              {big ? <BigCard tile={t} /> : <SmallCard tile={t} />}
            </View>
          ))}
          {Array.from({ length: per - row.length }, (_, n) => (
            <View key={`pad-${n}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A section's name, large, with a way to see all of it. */
function SectionTitle({ title, sectionId }: { title: string; sectionId?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: SPACE.md }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.sansBold, fontSize: 26, letterSpacing: -0.6, color: colors.accentInk }}>
        {title}
      </Text>
      {sectionId && (
        <Pressable onPress={() => router.navigate({ pathname: "/news", params: { section: sectionId } })} hitSlop={8} accessibilityRole="link">
          <Text variant="meta" color="accentInk" style={{ fontFamily: FONT.sansBold }}>
            See all ›
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** The topics in the side column, each opening the News page at that topic. */
const SIDE_TOPICS = ["good", "justice", "rights", "punjab", "achievement", "seva", "celebration", "heritage", "youth", "community", "latest"];
const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  good: "sunny-outline",
  justice: "scale-outline",
  rights: "shield-outline",
  punjab: "leaf-outline",
  achievement: "trophy-outline",
  seva: "heart-outline",
  celebration: "sparkles-outline",
  heritage: "library-outline",
  youth: "school-outline",
  community: "people-outline",
  latest: "time-outline",
};

function SideTopics() {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text variant="label" color="inkFaint" style={{ marginBottom: SPACE.xs }}>
        Topics
      </Text>
      {SIDE_TOPICS.map((id) => NEWS_SECTIONS.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => !!s)
        .map((s) => (
          <Pressable
            key={s.id}
            onPress={() => router.navigate({ pathname: "/news", params: { section: s.id } })}
            accessibilityRole="link"
            style={(state) => [styles.topic, { backgroundColor: (state as { hovered?: boolean }).hovered ? colors.accentWash : "transparent" }]}
          >
            <Ionicons name={ICONS[s.id] ?? "newspaper-outline"} size={17} color={colors.accentInk} />
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14.5, color: colors.ink }}>{s.label}</Text>
          </Pressable>
        ))}
      <Pressable
        onPress={() => router.navigate("/map")}
        accessibilityRole="link"
        style={(state) => [styles.topic, { backgroundColor: (state as { hovered?: boolean }).hovered ? colors.accentWash : "transparent" }]}
      >
        <Ionicons name="map-outline" size={17} color={colors.accentInk} />
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14.5, color: colors.ink }}>Story Map</Text>
      </Pressable>
    </View>
  );
}

const GAP = 18;
/** Sections of the feed shown under the paper, three stories each. */
const DESKS = ["good", "justice", "rights", "punjab", "achievement", "seva", "celebration", "heritage", "youth", "community"];

/**
 * The Today page as a wall of stories, the way a news app opens: the paper's
 * own stories as big cards, then the briefs and the day's news by topic as
 * smaller cards, with the topics and the day's Gurbani and calendar in a
 * column at the side.
 */
export function TodayGrid({ edition, side, foot }: { edition: Edition; side: ReactNode; foot?: ReactNode }) {
  const { width } = useWindowDimensions();
  const { dark } = useTheme();
  const { data } = useNews();
  const preview = usePreview();
  const withSide = width >= 1180;
  // More cards to a row as the window grows.
  const per = width >= 1700 ? 4 : width >= 980 ? 3 : width >= 640 ? 2 : 1;

  const [lead, ...features] = edition.articles.map((a) => fromArticle(edition, a));
  // Nothing twice: not the paper's own sources, and no story in two sections.
  const used = new Set<string>([...edition.articles.flatMap((a) => a.sources.map((s) => s.id)), ...edition.briefs.map((b) => b.source.id)]);
  // Top stories: the cover and the next features as big cards, the rest as small ones,
  // with the row topped up from the day's top news so no row has a gap.
  const bigCount = per === 1 ? 1 : per;
  const paper = [lead, ...features].filter((t): t is Tile => !!t);
  const gap = paper.length > bigCount ? (per - ((paper.length - bigCount) % per)) % per : 0;
  const topUp = data && gap
    ? NEWS_SECTIONS[0]!.stories(data.items).filter((i) => i.language === "en" && !used.has(i.id) && i.image).slice(0, gap)
    : [];
  topUp.forEach((i) => used.add(i.id));
  const top = [...paper, ...topUp.map((i) => fromStory(i, preview))];
  const desks = data
    ? DESKS.map((id) => NEWS_SECTIONS.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => !!s)
        .map((s) => {
          const stories = s
            .stories(data.items)
            .filter((i) => i.language === "en" && !used.has(i.id))
            .slice(0, s.id === "good" ? per * 2 : per);
          stories.forEach((i) => used.add(i.id));
          return { section: s, tiles: stories.map((i) => fromStory(i, preview)) };
        })
        .filter((d) => d.tiles.length > 0)
    : [];

  const main = (
    <View style={{ flex: 1, minWidth: 0, gap: SPACE.lg }}>
      <SectionTitle title="Top Stories" sectionId="top" />
      <Rows tiles={top.slice(0, bigCount)} per={per} big />
      {top.length > bigCount && <Rows tiles={top.slice(bigCount)} per={per} />}
      {edition.briefs.length > 0 && (
        <>
          <SectionTitle title="In Brief" />
          <Rows tiles={edition.briefs.map(fromBrief)} per={per} />
        </>
      )}
      {desks.map((d) => (
        <View key={d.section.id} style={{ gap: SPACE.lg }}>
          <SectionTitle title={d.section.label} sectionId={d.section.id} />
          <Rows tiles={d.tiles} per={per} />
        </View>
      ))}
      {foot}
    </View>
  );

  if (!withSide) {
    return (
      <View style={{ gap: SPACE.xl }}>
        {main}
        <View style={{ gap: SPACE.xl }}>{side}</View>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: SPACE.xxl, alignItems: "flex-start" }}>
      <View style={{ width: 260, gap: SPACE.xl, marginTop: SPACE.md }}>
        <View style={[styles.panel, { backgroundColor: dark ? "#1C1C1E" : "#FFFFFF" }]}>
          <SideTopics />
        </View>
        {side}
      </View>
      {main}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: 18, overflow: "hidden", shadowColor: "#000", shadowRadius: 18, shadowOffset: { width: 0, height: 4 } },
  cardText: { flex: 1, gap: 7, padding: 18 },
  topic: { flexDirection: "row", alignItems: "center", gap: SPACE.md, paddingVertical: 8, paddingHorizontal: SPACE.md, borderRadius: 10 },
  panel: { borderRadius: 18, padding: SPACE.md, shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: 14, shadowOffset: { width: 0, height: 3 } },
});
