import { Image } from "expo-image";
import { Link, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type TextStyle, type ViewStyle } from "react-native";
import { editionFileUrl, useCalendar, useEditions, useNews, type Edition, type EditionArt, type EditionArticle, type EditionBrief, type EditionParagraph, type EditionSource } from "@/lib/api";
import { openStory } from "@/lib/stories";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE, WIDE, TYPE } from "@/theme/tokens";
import { outletName } from "./StoryCard";
import { Text } from "./Text";

/**
 * The day's paper, set like a printed broadsheet. The front page has a
 * banner headline over the lead, one photo printed in black and white, and
 * the day's stories in narrow justified columns divided by hairlines, each
 * running a good way before it jumps to its own page. The briefs run along
 * the foot. Each story's page is set like a newspaper article: the page
 * line, a centred headline and deck, a byline, a dateline and the full text.
 * Every story is written by AI from the publishers' reporting, and says so.
 */

const dateLine = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

export const articleHref = (date: string, slug: string) => `/issue/${date}/${slug}` as Href;

/** Countries and regions: too broad for a dateline, which names a city. */
const BROAD = /^(punjab|india|pakistan|canada|united kingdom|united states|australia|new zealand|europe|asia|africa|middle east|england|scotland|wales|italy|germany|kenya|malaysia|singapore|delhi ncr)$/i;

/** A source's place: kept with new issues, looked up in the day's news for the first ones. */
function useSourceArt() {
  const { data } = useNews();
  const byId = new Map((data?.items ?? []).map((i) => [i.id, i]));
  return (s: EditionSource) => ({ place: s.place ?? byId.get(s.id)?.place?.name ?? null });
}
type Art = ReturnType<typeof useSourceArt>;

/** The article's picture: its illustration, or failing that its map. */
const pictureOf = (article: EditionArticle) => (article.art ? { art: article.art, kind: "illustration" as const } : article.map ? { art: article.map, kind: "map" as const } : null);

/** "LAHORE": the first city a source is tagged with that the article itself names, so the dateline is never a guess. */
function datelineOf(article: EditionArticle, art: Art) {
  const text = article.paragraphs.map((p) => p.text).join(" ").toLowerCase();
  for (const s of article.sources) {
    const { place } = art(s);
    if (place && !BROAD.test(place) && text.includes(place.toLowerCase())) return place.toUpperCase();
  }
  return null;
}

/** "Livemint, Swarajya and Telegraph India". */
function outlets(sources: EditionSource[]) {
  const names = [...new Set(sources.map((s) => outletName(s.outlet)))];
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The opening of an article for the front page: whole paragraphs, up to about `budget` characters. */
function opening(paragraphs: EditionParagraph[], budget: number) {
  const out: EditionParagraph[] = [];
  let used = 0;
  for (const p of paragraphs) {
    if (out.length && used + p.text.length > budget) break;
    out.push(p);
    used += p.text.length;
  }
  return out;
}

/** Splits paragraphs into `n` columns of about equal length, keeping their order. */
function columns<T extends { text: string }>(items: T[], n: number): T[][] {
  if (n <= 1) return [items];
  const total = items.reduce((s, p) => s + p.text.length, 0);
  const out: T[][] = Array.from({ length: n }, () => []);
  let used = 0;
  for (const p of items) {
    out[Math.min(n - 1, Math.floor((used + p.text.length / 2) / (total / n)))]!.push(p);
    used += p.text.length;
  }
  return out.filter((c) => c.length);
}

/** Newspaper column text: justified and hyphenated on the web for the article page; ragged right on the front, which reads more easily in narrow columns. */
function useColumnType(size: number, justify = true): TextStyle {
  const { colors } = useTheme();
  const web = Platform.OS === "web" ? ({ textAlign: justify ? "justify" : "left", hyphens: "auto", WebkitHyphens: "auto" } as TextStyle) : null;
  return { fontFamily: FONT.serif, fontSize: size, lineHeight: Math.round(size * 1.5), color: colors.ink, ...web };
}

/**
 * An illustration or a map, with its caption and credit under a hairline,
 * as a newspaper prints them. Leaves itself out if the file won't load.
 */
function Picture({ picture, compact = false, bare = false, aspect }: { picture: { art: EditionArt; kind: "illustration" | "map" } | null; compact?: boolean; bare?: boolean; aspect?: number }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!picture || failed) return null;
  const { art, kind } = picture;
  return (
    <View style={{ gap: 5 }}>
      <View style={{ width: "100%", aspectRatio: aspect ?? (kind === "map" ? 1200 / 750 : 3 / 2), backgroundColor: colors.sunken, overflow: "hidden" }}>
        <Image source={editionFileUrl(art.file)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={250} accessibilityLabel={art.alt} onError={() => setFailed(true)} />
      </View>
      {!bare && <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: SPACE.md }}>
        {!compact && kind === "illustration" ? (
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: TYPE.caption, lineHeight: 17, color: colors.inkSoft, flex: 1 }}>{art.caption}</Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Text variant="meta" color="inkFaint" style={{ fontSize: TYPE.caption, letterSpacing: 0.4, textTransform: "uppercase" }}>
          {kind === "map" ? "Map: Sikhe · Natural Earth" : "Illustration: AI, for Sikhe"}
        </Text>
      </View>}
    </View>
  );
}

/** The section and, where there is one, the place: "JUSTICE · MOHALI". */
function Kicker({ article, art, center }: { article: EditionArticle; art: Art; center?: boolean }) {
  const place = article.map?.caption?.toUpperCase() ?? datelineOf(article, art);
  return (
    <Text variant="label" color={article.tone === "good" ? "accentInk" : "danger"} style={[{ fontSize: TYPE.caption }, center && { textAlign: "center" }]}>
      {article.kicker}
      {place ? <Text variant="label" color="inkFaint" style={{ fontSize: TYPE.caption }}>{`  ·  ${place}`}</Text> : null}
    </Text>
  );
}

/** "By SIKHE", and under it what the story was written from. */
function Byline({ article, center = true }: { article: EditionArticle; center?: boolean }) {
  const align = center ? ({ textAlign: "center" } as const) : null;
  return (
    <View style={{ gap: 1 }}>
      <Text variant="meta" color="ink" style={[{ fontFamily: FONT.sansBold, fontSize: TYPE.caption, letterSpacing: 1.1, textTransform: "uppercase" }, align]}>
        By Sikhe
      </Text>
      <Text variant="meta" color="inkFaint" style={[{ fontSize: TYPE.caption, lineHeight: 16 }, align]}>
        {`Written by AI from ${outlets(article.sources)}`}
      </Text>
    </View>
  );
}

/** Hairline column rules: children side by side, divided as a newspaper divides its columns. */
function Columns({ children, gap = 14, style, weights }: { children: ReactNode[]; gap?: number; style?: ViewStyle; weights?: number[] }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: "row", alignItems: "stretch" }, style]}>
      {children.map((c, n) => (
        <View key={n} style={[{ flex: weights?.[n] ?? 1, minWidth: 0 }, n > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line, paddingLeft: gap, marginLeft: gap }]}>
          {c}
        </View>
      ))}
    </View>
  );
}

/** Paragraphs set as a newspaper sets them: indented, no space between, the first opening with the dateline. */
function Body({ paragraphs, dateline, size, justify = true }: { paragraphs: EditionParagraph[]; dateline: string | null; size: number; justify?: boolean }) {
  const type = useColumnType(size, justify);
  return (
    <View>
      {paragraphs.map((p, n) => (
        <Text key={n} style={type}>
          {n === 0 && dateline ? <Text style={[type, { fontFamily: FONT.sansBold, fontSize: size - 2.5, letterSpacing: 0.4 }]}>{`${dateline} — `}</Text> : " "}
          {p.text}
        </Text>
      ))}
    </View>
  );
}

/** The link from the front page to the whole story. */
function Jump({ edition, article }: { edition: Edition; article: EditionArticle }) {
  return (
    <Link href={articleHref(edition.date, article.slug)} asChild>
      <Pressable accessibilityRole="link" hitSlop={6} style={{ alignSelf: "flex-start", marginTop: 2 }}>
        <Text variant="meta" color="accentInk" style={{ fontFamily: FONT.sansBold, fontSize: TYPE.caption, letterSpacing: 0.2 }}>
          {`Read the full story  ›`}
        </Text>
      </Pressable>
    </Link>
  );
}

/** "At a glance": the story's key points, each one checked against its sources. */
function AtAGlance({ points, title = "At a glance" }: { points: string[]; title?: string }) {
  const { colors } = useTheme();
  if (!points.length) return null;
  return (
    <View style={[styles.glance, { backgroundColor: colors.sunken, borderTopColor: colors.rule }]}>
      <Text variant="label" color="ink" style={{ fontSize: TYPE.caption, letterSpacing: 1.2 }}>
        {title}
      </Text>
      {points.map((p, n) => (
        <View key={n} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
          <View style={{ width: 6, height: 6, backgroundColor: colors.accent, marginTop: 8, transform: [{ rotate: "45deg" }] }} />
          <Text style={{ fontFamily: FONT.serif, fontSize: TYPE.body, lineHeight: 23.5, color: colors.ink, flex: 1 }}>{p}</Text>
        </View>
      ))}
    </View>
  );
}

type Head = { size: number; deck: number };
const HEADS = { card: { size: TYPE.title, deck: TYPE.body }, lead: { size: TYPE.lead, deck: TYPE.deck }, leadTablet: { size: TYPE.head + 4, deck: TYPE.deck }, phone: { size: TYPE.title, deck: TYPE.body }, leadPhone: { size: TYPE.head, deck: TYPE.deck } } satisfies Record<string, Head>;

/**
 * A story on the front page, always in the same order so the page reads as
 * one system: picture, section, headline, deck, byline, the opening, and the
 * link to the rest. Everything is set flush left.
 */
function FrontStory({ edition, article, art, head, cols = 1, budget, text = TYPE.body, headline, picture = true, points = false }: { edition: Edition; article: EditionArticle; art: Art; head: Head; cols?: number; budget: number; text?: number; headline?: string; picture?: boolean; points?: boolean }) {
  const { colors } = useTheme();
  // The lead shows its key points instead of its opening, where it has them.
  const glance = points ? (article.keyPoints ?? []) : [];
  const paras = glance.length ? [] : opening(article.paragraphs, budget);
  const dateline = datelineOf(article, art);
  const split = columns(paras, cols);
  return (
    <View style={{ gap: SPACE.sm }}>
      {picture && (
        <View style={{ marginBottom: 4 }}>
          <Picture picture={pictureOf(article)} compact bare />
        </View>
      )}
      <Link href={articleHref(edition.date, article.slug)} asChild>
        <Pressable accessibilityRole="link" style={{ gap: 6 }}>
          {(state) => {
            const hovered = Boolean((state as { hovered?: boolean }).hovered);
            return (
              <>
                <Kicker article={article} art={art} />
                <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: head.size, lineHeight: Math.round(head.size * 1.14), letterSpacing: head.size > 30 ? -0.8 : -0.3, color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }}>
                  {headline ?? article.headline}
                </Text>
                <Text style={{ fontFamily: FONT.displayItalic, fontSize: head.deck, lineHeight: Math.round(head.deck * 1.38), color: colors.inkSoft }}>{article.dek}</Text>
              </>
            );
          }}
        </Pressable>
      </Link>
      <Byline article={article} center={false} />
      {glance.length > 0 && <AtAGlance points={glance} title="The story so far" />}
      {paras.length > 0 && <View style={{ marginTop: 2 }}>
        {split.length > 1 ? (
          <Columns>{split.map((c, n) => <Body key={n} paragraphs={c} dateline={n === 0 ? dateline : null} size={text} justify={false} />)}</Columns>
        ) : (
          <Body paragraphs={paras} dateline={dateline} size={text} justify={false} />
        )}
      </View>}
      <Jump edition={edition} article={article} />
    </View>
  );
}

/** The line under the nameplate, between rules: the issue, the date, and that it's written by AI. */
function Folio({ edition }: { edition: Edition }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < NARROW;
  const { data } = useCalendar(edition.date, 1);
  const style = { fontFamily: FONT.sansBold, fontSize: TYPE.caption, letterSpacing: 1, textTransform: "uppercase" } as const;
  return (
    <View style={[styles.folio, { borderColor: colors.rule }]}>
      <Text variant="meta" color="ink" style={[style, { flex: 1 }]} numberOfLines={1}>
        {`No. ${edition.issue}`}
      </Text>
      <Text variant="meta" color="ink" style={[style, { flex: narrow ? 2 : 3, textAlign: "center" }]} numberOfLines={1}>
        {narrow ? new Date(`${edition.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : dateLine(edition.date)}
      </Text>
      <Text variant="meta" color="ink" style={[style, { flex: 1, textAlign: "right" }]} numberOfLines={1}>
        {narrow ? "By AI" : (data?.today?.label ?? "Written by AI")}
      </Text>
    </View>
  );
}

/** A section's heading on the front page: a heavy rule, the name, and a line saying what's in it. */
function SectionHead({ title, note }: { title: string; note?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stripHead, { borderTopColor: colors.rule, borderBottomColor: colors.line }]}>
      <Text style={{ fontFamily: FONT.serifBold, fontSize: TYPE.title, lineHeight: 28, color: colors.ink }}>{title}</Text>
      {note ? (
        <Text variant="meta" color="inkFaint" style={{ fontSize: TYPE.caption, flexShrink: 1, textAlign: "right" }} numberOfLines={1}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** Rows of `perRow` equal cells divided by hairlines; the last row is padded so cells keep their width. */
function Grid<T>({ items, perRow, render, keyOf }: { items: T[]; perRow: number; render: (item: T) => ReactNode; keyOf: (item: T) => string }) {
  const { colors } = useTheme();
  const rows = Array.from({ length: Math.ceil(items.length / perRow) }, (_, r) => items.slice(r * perRow, r * perRow + perRow));
  return (
    <View style={{ gap: SPACE.xl }}>
      {rows.map((row, r) => (
        <Columns key={r} gap={perRow > 1 ? 18 : 14} style={r > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.xl } : undefined}>
          {[...row.map((x) => <View key={keyOf(x)}>{render(x)}</View>), ...Array.from({ length: perRow - row.length }, (_, n) => <View key={`empty-${n}`} />)]}
        </Columns>
      ))}
    </View>
  );
}

/** The briefs along the foot of the page, in the same grid as the stories. */
function BriefsStrip({ briefs, perRow }: { briefs: EditionBrief[]; perRow: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: SPACE.lg }}>
      <SectionHead title="In Brief" note="More news of the kaum, linked to the publishers" />
      <Grid
        items={briefs}
        perRow={perRow}
        keyOf={(b) => b.source.id}
        render={(b) => (
          <Pressable accessibilityRole="link" onPress={() => openStory(b.source)} style={{ gap: 4 }}>
            <Text variant="label" color="inkSoft" style={{ fontSize: TYPE.caption }}>
              {b.kicker}
            </Text>
            <Text style={{ fontFamily: FONT.serifBold, fontSize: TYPE.deck, lineHeight: 22.5, color: colors.ink }}>{b.headline}</Text>
            <Text style={{ fontFamily: FONT.serif, fontSize: TYPE.small, lineHeight: 21.5, color: colors.inkSoft }}>{b.text}</Text>
            <Text variant="meta" color="inkFaint" style={{ fontSize: TYPE.caption }}>{`${outletName(b.source.outlet)} ›`}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

/** The top story: its picture, headline, summary and reading time. */
function Hero({ edition, article, art, compact }: { edition: Edition; article: EditionArticle; art: Art; compact: boolean }) {
  const { colors } = useTheme();
  const size = compact ? TYPE.subhead : TYPE.head;
  return (
    <Link href={articleHref(edition.date, article.slug)} asChild>
      <Pressable accessibilityRole="link" style={{ gap: SPACE.md }}>
        {(state) => (
          <>
            <Picture picture={pictureOf(article)} bare aspect={16 / 9} />
            <Kicker article={article} art={art} />
            <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.12), letterSpacing: -0.5, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>
              {article.headline}
            </Text>
            <Text style={{ fontFamily: FONT.serif, fontSize: TYPE.body, lineHeight: 25, color: colors.inkSoft }} numberOfLines={3}>
              {article.dek}
            </Text>
            <Text variant="meta" color="accentInk" style={{ fontFamily: FONT.sansBold }}>{`Read the story  ·  ${article.readMinutes} min  ›`}</Text>
          </>
        )}
      </Pressable>
    </Link>
  );
}

/** A small heading over a column. */
function ColumnHead({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: 6, marginBottom: 2 }}>
      <Text variant="label" color="ink">
        {title}
      </Text>
    </View>
  );
}

/** Another story, compact: a small picture beside its section and headline. */
function StoryRow({ edition, article, art }: { edition: Edition; article: EditionArticle; art: Art }) {
  const { colors } = useTheme();
  return (
    <Link href={articleHref(edition.date, article.slug)} asChild>
      <Pressable accessibilityRole="link" style={StyleSheet.flatten([styles.row, { borderTopColor: colors.line }])}>
        {(state) => (
          <>
            <View style={{ width: 96 }}>
              <Picture picture={pictureOf(article)} bare aspect={4 / 3} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Kicker article={article} art={art} />
              <Text style={{ fontFamily: FONT.serifBold, fontSize: TYPE.body, lineHeight: 22, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={4}>
                {article.headline}
              </Text>
            </View>
          </>
        )}
      </Pressable>
    </Link>
  );
}

/** A brief: headline and source, linked to the publisher. */
function BriefRow({ brief, full }: { brief: EditionBrief; full: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="link" onPress={() => openStory(brief.source)} style={StyleSheet.flatten([styles.brief, { borderTopColor: colors.line }])}>
      {(state) => (
        <>
          <Text style={{ fontFamily: FONT.serifBold, fontSize: TYPE.small, lineHeight: 21, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={3}>
            {brief.headline}
          </Text>
          {full && <Text style={{ fontFamily: FONT.serif, fontSize: TYPE.small, lineHeight: 21, color: colors.inkSoft }}>{brief.text}</Text>}
          <Text variant="meta" color="inkFaint">{`${brief.kicker}  ·  ${outletName(brief.source.outlet)} ›`}</Text>
        </>
      )}
    </Pressable>
  );
}

/**
 * The Today page, set to show as much as fits on one screen: on wide
 * screens three columns (the top story, the day's other stories, the
 * briefs); on tablets two; on phones one.
 */
export function Magazine({ edition, under }: { edition: Edition; under?: ReactNode }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const narrow = width < NARROW;
  const art = useSourceArt();
  const [lead, ...rest] = edition.articles;
  if (!lead) return null;
  const stories = rest.length > 0 && (
    <View>
      <ColumnHead title="More stories" />
      {rest.map((a) => (
        <StoryRow key={a.slug} edition={edition} article={a} art={art} />
      ))}
    </View>
  );
  const briefs = edition.briefs.length > 0 && (
    <View>
      <ColumnHead title="In brief" />
      {edition.briefs.map((b) => (
        <BriefRow key={b.source.id} brief={b} full={false} />
      ))}
    </View>
  );
  const rule = { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line, paddingLeft: SPACE.xl } as const;
  return (
    <View style={{ gap: SPACE.lg }}>
      <Text variant="label" color="inkSoft">{`${dateLine(edition.date)}  ·  Issue ${edition.issue}`}</Text>
      {wide ? (
        <View style={{ flexDirection: "row", gap: SPACE.xl, alignItems: "flex-start" }}>
          <View style={{ flex: 2, minWidth: 0 }}>
            <Hero edition={edition} article={lead} art={art} compact={false} />
          </View>
          <View style={[{ flex: 1.25, minWidth: 0, gap: SPACE.xl }, rule]}>
            {stories}
            {under}
          </View>
          <View style={[{ flex: 1, minWidth: 0 }, rule]}>{briefs}</View>
        </View>
      ) : narrow ? (
        <View style={{ gap: SPACE.xl }}>
          <Hero edition={edition} article={lead} art={art} compact />
          {stories}
          {under}
          {briefs}
        </View>
      ) : (
        <View style={{ gap: SPACE.xl }}>
          <Hero edition={edition} article={lead} art={art} compact />
          <View style={{ flexDirection: "row", gap: SPACE.xl, alignItems: "flex-start" }}>
            <View style={{ flex: 1.2, minWidth: 0, gap: SPACE.xl }}>
              {stories}
              {under}
            </View>
            <View style={[{ flex: 1, minWidth: 0 }, rule]}>{briefs}</View>
          </View>
        </View>
      )}
    </View>
  );
}

/** A story's card on the Today page: picture, section, headline, deck and reading time, all one link. */
function StoryCard({ edition, article, art, size }: { edition: Edition; article: EditionArticle; art: Art; size: number }) {
  const { colors } = useTheme();
  return (
    <Link href={articleHref(edition.date, article.slug)} asChild>
      <Pressable accessibilityRole="link" style={{ gap: 7 }}>
        {(state) => (
          <>
            <Picture picture={pictureOf(article)} compact bare />
            <View style={{ height: 4 }} />
            <Kicker article={article} art={art} />
            <Text style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.18), letterSpacing: -0.3, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>{article.headline}</Text>
            <Text style={{ fontFamily: FONT.displayItalic, fontSize: TYPE.body, lineHeight: 22.5, color: colors.inkSoft }}>{article.dek}</Text>
            <Text variant="meta" color="accentInk" style={{ fontFamily: FONT.sansBold, fontSize: TYPE.caption, marginTop: 2 }}>{`${article.readMinutes} min read  ›`}</Text>
          </>
        )}
      </Pressable>
    </Link>
  );
}

/** A small card for another story: picture, section, headline and reading time. */
function MiniCard({ edition, article, art }: { edition: Edition; article: EditionArticle; art: Art }) {
  const { colors } = useTheme();
  return (
    <Link href={articleHref(edition.date, article.slug)} asChild>
      <Pressable accessibilityRole="link" style={{ gap: 6 }}>
        {(state) => (
          <>
            <Picture picture={pictureOf(article)} compact bare />
            <Kicker article={article} art={art} />
            <Text style={{ fontFamily: FONT.serifBold, fontSize: TYPE.read, lineHeight: 23.5, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>{article.headline}</Text>
            <Text variant="meta" color="inkFaint" style={{ fontSize: TYPE.caption }}>{`${article.readMinutes} min read`}</Text>
          </>
        )}
      </Pressable>
    </Link>
  );
}

/** On the web, scrolls smoothly to a section of the story. */
const jumpTo = (id: string) => {
  if (Platform.OS === "web") (globalThis as { document?: { getElementById(id: string): { scrollIntoView(o: object): void } | null } }).document?.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
};

/** A heading in the side panel. */
function RailHead({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 3, borderTopColor: colors.rule, paddingTop: 6 }}>
      <Text variant="label" color="ink" style={{ fontSize: TYPE.caption, letterSpacing: 1.2 }}>
        {children}
      </Text>
    </View>
  );
}

/** The previous and next stories in the paper, as two large links. */
function StoryNav({ edition, article }: { edition: Edition; article: EditionArticle }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < NARROW;
  const at = edition.articles.indexOf(article);
  const prev = edition.articles[at - 1];
  const next = edition.articles[at + 1] ?? edition.articles[0];
  const cell = (a: EditionArticle | undefined, label: string, right: boolean) =>
    a ? (
      <Link href={articleHref(edition.date, a.slug)} asChild>
        <Pressable accessibilityRole="link" style={StyleSheet.flatten([styles.navCell, { borderColor: colors.line, backgroundColor: colors.surface }, right && { alignItems: "flex-end" }])}>
          <Text variant="label" color="accentInk" style={{ fontSize: TYPE.caption }}>
            {label}
          </Text>
          <Text style={{ fontFamily: FONT.serifBold, fontSize: TYPE.body, lineHeight: 22, color: colors.ink, textAlign: right ? "right" : "left" }} numberOfLines={3}>
            {a.headline}
          </Text>
        </Pressable>
      </Link>
    ) : (
      <View style={{ flex: 1 }} />
    );
  return (
    <View style={{ flexDirection: narrow ? "column" : "row", gap: SPACE.md }}>
      {cell(prev, "‹  Previous story", false)}
      {cell(next === article ? undefined : next, at + 1 < edition.articles.length ? "Next story  ›" : "Back to the top story  ›", !narrow)}
    </View>
  );
}

/**
 * One of the paper's stories on its own page. The header and picture run
 * across the top; under them the story in one reading column and, on wide
 * screens, a side panel that stays in view: the story at a glance, its
 * sections to jump to, and its sources. It ends with the next story.
 */
export function ArticlePage({ edition, article }: { edition: Edition; article: EditionArticle }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const wide = width >= WIDE;
  const art = useSourceArt();
  const dateline = datelineOf(article, art);
  const size = narrow ? TYPE.head : TYPE.lead;
  const body: TextStyle = { fontFamily: FONT.serif, fontSize: narrow ? TYPE.deck : TYPE.read, lineHeight: narrow ? 30 : 32, color: colors.ink };
  // The pull quote sits after the third paragraph, in long enough stories; the map after the fifth when the story also has an illustration.
  const pullAt = article.pullQuote && article.paragraphs.length >= 6 ? 3 : -1;
  const mapAt = article.art && article.map ? Math.min(5, article.paragraphs.length - 1) : -1;
  const others = edition.articles.filter((a) => a.slug !== article.slug);
  const sections = article.paragraphs.map((p, n) => ({ n, title: p.subhead })).filter((x): x is { n: number; title: string } => !!x.title);
  const points = article.keyPoints ?? [];
  const sticky = Platform.OS === "web" ? ({ position: "sticky", top: 16 } as unknown as ViewStyle) : null;
  const maxWidth = wide ? 1080 : 720;

  const header = (
    <View style={{ gap: SPACE.md }}>
      <Link href={`/issue/${edition.date}` as Href} asChild>
        <Pressable accessibilityRole="link" hitSlop={6} style={{ alignSelf: "flex-start" }}>
          <Text variant="meta" color="inkSoft" style={{ fontFamily: FONT.sansBold, fontSize: TYPE.caption, letterSpacing: 0.8, textTransform: "uppercase" }}>
            {`‹  Today's paper  ·  No. ${edition.issue}  ·  ${dateLine(edition.date)}`}
          </Text>
        </Pressable>
      </Link>
      <View style={{ height: 3, backgroundColor: colors.rule }} />
      <View style={{ gap: SPACE.md, marginTop: SPACE.sm, maxWidth: 880 }}>
        <Kicker article={article} art={art} />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.09), letterSpacing: narrow ? -0.4 : -1, color: colors.ink }}>
          {article.headline}
        </Text>
        <Text style={{ fontFamily: FONT.displayItalic, fontSize: TYPE.deck + (narrow ? 0 : 2), lineHeight: narrow ? 26 : 29, color: colors.inkSoft, maxWidth: 760 }}>{article.dek}</Text>
      </View>
      <View style={[styles.byline, { borderColor: colors.line }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold, fontSize: TYPE.caption, letterSpacing: 0.4 }}>
            {`By Sikhe  ·  ${article.readMinutes} min read  ·  ${article.sources.length} sources`}
          </Text>
          <Text variant="meta" color="inkFaint" style={{ fontSize: TYPE.caption, lineHeight: 15 }}>{`Written by AI from the reporting of ${outlets(article.sources)}`}</Text>
        </View>
      </View>
    </View>
  );

  const story = (
    <View>
      {article.paragraphs.map((p, n) => (
        <View key={n}>
          {p.subhead ? (
            <View nativeID={`section-${n}`} style={{ marginTop: SPACE.xl, marginBottom: SPACE.md, gap: 8 }}>
              <View style={{ width: 28, height: 3, backgroundColor: colors.accent }} />
              <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: TYPE.title, lineHeight: 28, color: colors.ink }}>{p.subhead}</Text>
            </View>
          ) : null}
          <Text style={[body, { marginBottom: SPACE.lg + 2 }]}>
            {n === 0 && dateline ? <Text style={[body, { fontFamily: FONT.sansBold, fontSize: TYPE.small, letterSpacing: 0.5 }]}>{`${dateline} — `}</Text> : null}
            {p.text}
            {n === article.paragraphs.length - 1 ? <Text style={[body, { color: colors.accent }]}>{"  ■"}</Text> : null}
          </Text>
          {n === mapAt && article.map ? (
            <View style={[styles.aside, { borderColor: colors.line }]}>
              <Text variant="label" color="inkSoft" style={{ fontSize: TYPE.caption }}>
                Where it happened
              </Text>
              <Picture picture={{ art: article.map, kind: "map" }} compact />
            </View>
          ) : null}
          {n + 1 === pullAt && (
            <View style={[styles.pull, { borderLeftColor: colors.accent }]}>
              <Text style={{ fontFamily: FONT.displayItalic, fontSize: narrow ? TYPE.title : TYPE.subhead, lineHeight: narrow ? 30 : 35, color: colors.ink }}>{article.pullQuote}</Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );

  const sources = (compact: boolean) => (
    <View style={{ gap: 2 }}>
      {article.sources.map((s, n) => (
        <Pressable key={s.id} accessibilityRole="link" onPress={() => openStory(s)} style={StyleSheet.flatten([styles.source, { borderBottomColor: colors.line }])}>
          <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, width: 16 }}>{`${n + 1}`}</Text>
          <Text variant="small" style={{ flex: 1 }} numberOfLines={compact ? 2 : undefined}>
            <Text variant="small" color="ink" style={{ fontFamily: FONT.sansBold }}>
              {outletName(s.outlet)}
            </Text>
            {compact ? "" : `  ${s.title}`}
          </Text>
          <Text variant="small" color="accentInk">
            ›
          </Text>
        </Pressable>
      ))}
    </View>
  );

  const rail = (
    <View style={{ gap: SPACE.xl }}>
      <AtAGlance points={points} />
      {sections.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          <RailHead>In this story</RailHead>
          {sections.map((x) => (
            <Pressable key={x.n} accessibilityRole="link" onPress={() => jumpTo(`section-${x.n}`)} hitSlop={4}>
              {(state) => (
                <Text style={{ fontFamily: FONT.serif, fontSize: TYPE.small, lineHeight: 21, color: (state as { hovered?: boolean }).hovered ? colors.accentInk : colors.ink }}>{x.title}</Text>
              )}
            </Pressable>
          ))}
        </View>
      )}
      <View style={{ gap: SPACE.sm }}>
        <RailHead>Sources</RailHead>
        {sources(true)}
      </View>
    </View>
  );

  const end = (
    <View style={{ gap: SPACE.xl }}>
      <View style={{ gap: SPACE.sm }}>
        <SectionHead title="Sources" note={`${article.sources.length} reports, linked to the publishers`} />
        {sources(false)}
        <Text variant="meta" color="inkFaint" style={{ marginTop: SPACE.sm }}>
          Sikhe wrote this story with AI from the reporting above. A checker removes any sentence whose numbers or quotations aren&apos;t in its sources.
        </Text>
      </View>
      <StoryNav edition={edition} article={article} />
    </View>
  );

  return (
    <View style={{ gap: narrow ? SPACE.xl : SPACE.xxl, width: "100%", maxWidth, alignSelf: "center" }}>
      {header}
      <Picture picture={pictureOf(article)} />
      {wide ? (
        <View style={{ flexDirection: "row", gap: 48, alignItems: "flex-start" }}>
          <View style={{ flex: 1, minWidth: 0, maxWidth: 700, gap: SPACE.xxl }}>
            {story}
            {end}
          </View>
          <View style={[{ width: 290 }, sticky]}>{rail}</View>
        </View>
      ) : (
        <View style={{ gap: SPACE.xl }}>
          <AtAGlance points={points} />
          {story}
          {end}
        </View>
      )}
      {others.length > 0 && (
        <View style={{ gap: SPACE.lg }}>
          <SectionHead title="More in Today's Paper" />
          <Grid items={others} perRow={narrow ? 1 : wide ? Math.min(4, others.length) : 2} keyOf={(a) => a.slug} render={(a) => <MiniCard edition={edition} article={a} art={art} />} />
        </View>
      )}
    </View>
  );
}

/** Earlier issues, to read again, in a compact grid. */
export function BackIssues({ current }: { current: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { data } = useEditions();
  const earlier = (data ?? []).filter((e) => e.date !== current).slice(0, 8);
  if (!earlier.length) return null;
  const perRow = width >= WIDE ? 4 : width >= NARROW ? 2 : 1;
  return (
    <View style={{ gap: SPACE.sm }}>
      <View style={{ borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: 6 }}>
        <Text variant="label" color="ink">
          Earlier papers
        </Text>
      </View>
      <Grid
        items={earlier}
        perRow={perRow}
        keyOf={(e) => e.date}
        render={(e) => (
          <Link href={`/issue/${e.date}` as Href} asChild>
            <Pressable accessibilityRole="link" style={{ gap: 3, paddingTop: SPACE.sm }}>
              <Text variant="meta" color="inkFaint">{`No. ${e.issue}  ·  ${new Date(`${e.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`}</Text>
              <Text style={{ fontFamily: FONT.serifBold, fontSize: TYPE.small, lineHeight: 21, color: colors.ink }} numberOfLines={3}>
                {e.headline}
              </Text>
            </Pressable>
          </Link>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  folio: { flexDirection: "row", alignItems: "center", gap: SPACE.md, borderTopWidth: 1, borderBottomWidth: 3, paddingVertical: 5, marginTop: -SPACE.md },
  readButton: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.md, paddingVertical: SPACE.md, borderTopWidth: StyleSheet.hairlineWidth },
  brief: { gap: 3, paddingVertical: SPACE.sm + 2, borderTopWidth: StyleSheet.hairlineWidth },
  glance: { gap: SPACE.md, borderTopWidth: 3, padding: SPACE.lg, paddingTop: SPACE.md },
  navCell: { flex: 1, gap: 6, borderWidth: StyleSheet.hairlineWidth, padding: SPACE.lg },
  byline: { flexDirection: "row", alignItems: "center", gap: SPACE.md, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.md, marginTop: SPACE.sm },
  aside: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.md, marginBottom: SPACE.xl, gap: 6 },
  source: { flexDirection: "row", alignItems: "baseline", gap: SPACE.sm, paddingVertical: SPACE.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  stripHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: SPACE.md, borderTopWidth: 3, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  pull: { borderLeftWidth: 4, paddingLeft: SPACE.xl, paddingVertical: SPACE.sm, marginVertical: SPACE.md, marginBottom: SPACE.xl },
  entry: { gap: 4, paddingVertical: SPACE.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
