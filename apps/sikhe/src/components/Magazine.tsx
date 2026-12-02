import { Image } from "expo-image";
import { Link, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type TextStyle, type ViewStyle } from "react-native";
import { editionFileUrl, useCalendar, useEditions, useNews, type Edition, type EditionArt, type EditionArticle, type EditionBrief, type EditionParagraph, type EditionSource } from "@/lib/api";
import { openStory } from "@/lib/stories";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE, WIDE } from "@/theme/tokens";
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
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: 12.5, lineHeight: 17, color: colors.inkSoft, flex: 1 }}>{art.caption}</Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Text variant="meta" color="inkFaint" style={{ fontSize: 9, letterSpacing: 0.4, textTransform: "uppercase" }}>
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
    <Text variant="label" color={article.tone === "good" ? "accentInk" : "danger"} style={[{ fontSize: 9.5 }, center && { textAlign: "center" }]}>
      {article.kicker}
      {place ? <Text variant="label" color="inkFaint" style={{ fontSize: 9.5 }}>{`  ·  ${place}`}</Text> : null}
    </Text>
  );
}

/** "By SIKHE", and under it what the story was written from. */
function Byline({ article, center = true }: { article: EditionArticle; center?: boolean }) {
  const align = center ? ({ textAlign: "center" } as const) : null;
  return (
    <View style={{ gap: 1 }}>
      <Text variant="meta" color="ink" style={[{ fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 1.1, textTransform: "uppercase" }, align]}>
        By Sikhe
      </Text>
      <Text variant="meta" color="inkFaint" style={[{ fontSize: 10, lineHeight: 13 }, align]}>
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
        <Text variant="meta" color="accentInk" style={{ fontFamily: FONT.sansBold, fontSize: 12, letterSpacing: 0.2 }}>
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
      <Text variant="label" color="ink" style={{ fontSize: 10, letterSpacing: 1.2 }}>
        {title}
      </Text>
      {points.map((p, n) => (
        <View key={n} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
          <View style={{ width: 6, height: 6, backgroundColor: colors.accent, marginTop: 8, transform: [{ rotate: "45deg" }] }} />
          <Text style={{ fontFamily: FONT.serif, fontSize: 15.5, lineHeight: 22, color: colors.ink, flex: 1 }}>{p}</Text>
        </View>
      ))}
    </View>
  );
}

type Head = { size: number; deck: number };
const HEADS = { card: { size: 21, deck: 14.5 }, lead: { size: 31, deck: 16.5 }, leadTablet: { size: 29, deck: 16 }, phone: { size: 24, deck: 15.5 }, leadPhone: { size: 27, deck: 16 } } satisfies Record<string, Head>;

/**
 * A story on the front page, always in the same order so the page reads as
 * one system: picture, section, headline, deck, byline, the opening, and the
 * link to the rest. Everything is set flush left.
 */
function FrontStory({ edition, article, art, head, cols = 1, budget, text = 14.5, headline, picture = true, points = false }: { edition: Edition; article: EditionArticle; art: Art; head: Head; cols?: number; budget: number; text?: number; headline?: string; picture?: boolean; points?: boolean }) {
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
          <Picture picture={pictureOf(article)} compact bare aspect={2} />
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

/** A section's heading on the front page: a heavy rule, the name, and a line saying what's in it. */
function SectionHead({ title, note }: { title: string; note?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stripHead, { borderTopColor: colors.rule, borderBottomColor: colors.line }]}>
      <Text style={{ fontFamily: FONT.serifBold, fontSize: 16, color: colors.ink }}>{title}</Text>
      {note ? (
        <Text variant="meta" color="inkFaint" style={{ fontSize: 10.5, flexShrink: 1, textAlign: "right" }} numberOfLines={1}>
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
          {[...row.map((x) => <View key={keyOf(x)} style={{ flex: 1 }}>{render(x)}</View>), ...Array.from({ length: perRow - row.length }, (_, n) => <View key={`empty-${n}`} />)]}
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
            <Text variant="label" color="inkSoft" style={{ fontSize: 9.5 }}>
              {b.kicker}
            </Text>
            <Text style={{ fontFamily: FONT.serifBold, fontSize: 16, lineHeight: 20, color: colors.ink }}>{b.headline}</Text>
            <Text style={{ fontFamily: FONT.serif, fontSize: 13.5, lineHeight: 19.5, color: colors.inkSoft }}>{b.text}</Text>
            <Text variant="meta" color="inkFaint" style={{ fontSize: 10.5 }}>{`${outletName(b.source.outlet)} ›`}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

/**
 * The front page of one day's paper, in three parts that read the same at
 * every width: the lead story with its picture, the day's other stories as
 * cards of one shape, and the briefs.
 */
export function Magazine({ edition }: { edition: Edition }) {
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const narrow = width < NARROW;
  const art = useSourceArt();
  const [lead, ...rest] = edition.articles;
  if (!lead) return null;
  const leadHead = lead.banner ?? lead.headline;
  const card = (x: EditionArticle) => <StoryCard edition={edition} article={x} art={art} narrow={narrow} />;

  return (
    <View style={{ gap: narrow ? SPACE.xl : SPACE.xxl }}>
      {narrow ? (
        <FrontStory edition={edition} article={lead} art={art} head={HEADS.leadPhone} budget={700} text={16} headline={leadHead} />
      ) : wide ? (
        <Columns gap={22} weights={[1.1, 1]}>
          {[
            <Picture key="p" picture={pictureOf(lead)} aspect={16 / 10} />,
            <FrontStory key="s" edition={edition} article={lead} art={art} head={HEADS.lead} budget={650} text={15} headline={leadHead} picture={false} />,
          ]}
        </Columns>
      ) : (
        <View style={{ gap: SPACE.lg }}>
          <Picture picture={pictureOf(lead)} aspect={2} />
          <FrontStory edition={edition} article={lead} art={art} head={HEADS.leadTablet} budget={1400} cols={2} text={15} headline={leadHead} picture={false} />
        </View>
      )}
      {rest.length > 0 && (
        <View style={{ gap: SPACE.lg }}>
          <SectionHead title="Today's Stories" note={narrow ? undefined : "Each one written in full on its own page"} />
          <Stack items={rest} render={(x) => (narrow ? card(x) : <StoryRow edition={edition} article={x} art={art} wide={wide} />)} />
        </View>
      )}
      {edition.briefs.length > 0 && <BriefsStrip briefs={edition.briefs} perRow={narrow ? 1 : wide ? 4 : 2} />}
      <Text variant="meta" color="inkFaint" style={{ textAlign: "center", fontSize: 10 }}>
        Every story in this paper is written by AI from the publishers&apos; own reporting, which each one lists and links. Illustrations are made by AI for Sikhe, and maps by Sikhe from Natural Earth.
      </Text>
    </View>
  );
}

/** The day's stories one under another, divided by hairlines. */
function Stack({ items, render }: { items: EditionArticle[]; render: (item: EditionArticle) => ReactNode }) {
  const { colors } = useTheme();
  return (
    <View>
      {items.map((x, n) => (
        <View key={x.slug} style={n > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, marginTop: SPACE.lg, paddingTop: SPACE.lg } : undefined}>
          {render(x)}
        </View>
      ))}
    </View>
  );
}

/**
 * A story on the Today page at laptop and tablet widths, every one the same
 * size: the picture on the left, and beside it the section, headline,
 * summary, byline, the opening in three lines and the link.
 */
function StoryRow({ edition, article, art, wide }: { edition: Edition; article: EditionArticle; art: Art; wide: boolean }) {
  const { colors } = useTheme();
  const dateline = datelineOf(article, art);
  const size = wide ? 22 : 20;
  const text = 14.5;
  const type = useColumnType(text, false);
  return (
    <View style={{ flexDirection: "row", gap: SPACE.xl, alignItems: "flex-start" }}>
      <Link href={articleHref(edition.date, article.slug)} asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={article.headline} style={{ width: wide ? 340 : 260 }}>
          <Picture picture={pictureOf(article)} compact bare aspect={16 / 10} />
        </Pressable>
      </Link>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <Kicker article={article} art={art} />
        <Link href={articleHref(edition.date, article.slug)} asChild>
          <Pressable accessibilityRole="link">
            {(state) => (
              <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.18), letterSpacing: -0.2, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={2}>
                {article.headline}
              </Text>
            )}
          </Pressable>
        </Link>
        <Text style={{ fontFamily: FONT.displayItalic, fontSize: 15, lineHeight: 21, color: colors.inkSoft }} numberOfLines={2}>
          {article.dek}
        </Text>
        <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.6, textTransform: "uppercase" }}>
          {`By Sikhe  ·  ${article.readMinutes} min read`}
        </Text>
        {article.paragraphs[0] && (
          <Text style={type} numberOfLines={3}>
            {dateline ? <Text style={[type, { fontFamily: FONT.sansBold, fontSize: text - 2.5, letterSpacing: 0.4 }]}>{`${dateline} — `}</Text> : null}
            {article.paragraphs[0].text}
          </Text>
        )}
        <Jump edition={edition} article={article} />
      </View>
    </View>
  );
}

/**
 * A story's card on the Today page, kept even with its neighbours: picture,
 * section, headline and summary (three lines each at most), a short byline,
 * the opening in five lines, and the link, set along the card's foot.
 */
function StoryCard({ edition, article, art, narrow }: { edition: Edition; article: EditionArticle; art: Art; narrow: boolean }) {
  const { colors } = useTheme();
  const dateline = datelineOf(article, art);
  const size = narrow ? 22 : 19;
  const text = narrow ? 16 : 14.5;
  const type = useColumnType(text, false);
  return (
    <View style={{ flex: 1, gap: SPACE.sm }}>
      <Link href={articleHref(edition.date, article.slug)} asChild>
        <Pressable accessibilityRole="link" style={{ gap: 7 }}>
          {(state) => (
            <>
              <View style={{ marginBottom: 4 }}>
                <Picture picture={pictureOf(article)} compact bare aspect={2} />
              </View>
              <Kicker article={article} art={art} />
              <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.18), letterSpacing: -0.2, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={3}>
                {article.headline}
              </Text>
              <Text style={{ fontFamily: FONT.displayItalic, fontSize: 14.5, lineHeight: 20, color: colors.inkSoft }} numberOfLines={3}>
                {article.dek}
              </Text>
            </>
          )}
        </Pressable>
      </Link>
      <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.6, textTransform: "uppercase" }}>
        {`By Sikhe  ·  ${article.readMinutes} min read`}
      </Text>
      {!narrow && article.paragraphs[0] && (
        <Text style={type} numberOfLines={5}>
          {dateline ? <Text style={[type, { fontFamily: FONT.sansBold, fontSize: text - 2.5, letterSpacing: 0.4 }]}>{`${dateline} — `}</Text> : null}
          {article.paragraphs[0].text}
        </Text>
      )}
      <View style={{ marginTop: "auto", paddingTop: 2 }}>
        <Jump edition={edition} article={article} />
      </View>
    </View>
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
            <Text style={{ fontFamily: FONT.serifBold, fontSize: 17, lineHeight: 21.5, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>{article.headline}</Text>
            <Text variant="meta" color="inkFaint" style={{ fontSize: 10.5 }}>{`${article.readMinutes} min read`}</Text>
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
      <Text variant="label" color="ink" style={{ fontSize: 10, letterSpacing: 1.2 }}>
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
          <Text variant="label" color="accentInk" style={{ fontSize: 10 }}>
            {label}
          </Text>
          <Text style={{ fontFamily: FONT.serifBold, fontSize: 17, lineHeight: 22, color: colors.ink, textAlign: right ? "right" : "left" }} numberOfLines={3}>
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
  const size = narrow ? 28 : wide ? 34 : 32;
  const body: TextStyle = { fontFamily: FONT.serif, fontSize: narrow ? 17.5 : 18.5, lineHeight: narrow ? 29 : 31, color: colors.ink };
  // The pull quote sits after the third paragraph, in long enough stories; the map after the fifth when the story also has an illustration.
  const pullAt = article.pullQuote && article.paragraphs.length >= 6 ? 3 : -1;
  const mapAt = !wide && article.art && article.map ? Math.min(5, article.paragraphs.length - 1) : -1;
  const others = edition.articles.filter((a) => a.slug !== article.slug);
  const sections = article.paragraphs.map((p, n) => ({ n, title: p.subhead })).filter((x): x is { n: number; title: string } => !!x.title);
  const points = article.keyPoints ?? [];
  const sticky = Platform.OS === "web" ? ({ position: "sticky", top: 16 } as unknown as ViewStyle) : null;
  const maxWidth = wide ? 1160 : 720;

  const back = (
    <View style={{ gap: SPACE.sm }}>
      <Link href={`/issue/${edition.date}` as Href} asChild>
        <Pressable accessibilityRole="link" hitSlop={6} style={{ alignSelf: "flex-start" }}>
          <Text variant="meta" color="inkSoft" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.8, textTransform: "uppercase" }}>
            {`‹  Today's paper  ·  No. ${edition.issue}  ·  ${dateLine(edition.date)}`}
          </Text>
        </Pressable>
      </Link>
      <View style={{ height: 3, backgroundColor: colors.rule }} />
    </View>
  );

  const header = (
    <View style={{ gap: SPACE.md }}>
      <Kicker article={article} art={art} />
      <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.12), letterSpacing: narrow ? -0.3 : -0.6, color: colors.ink }}>
        {article.headline}
      </Text>
      <Text style={{ fontFamily: FONT.displayItalic, fontSize: narrow ? 17.5 : 19, lineHeight: narrow ? 25 : 27, color: colors.inkSoft }}>{article.dek}</Text>
      <View style={[styles.byline, { borderColor: colors.line }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold, fontSize: 11.5, letterSpacing: 0.4 }}>
            {`By Sikhe  ·  ${article.readMinutes} min read  ·  ${article.sources.length} sources`}
          </Text>
          <Text variant="meta" color="inkFaint" style={{ fontSize: 11, lineHeight: 15 }} numberOfLines={2}>{`Written by AI from the reporting of ${outlets(article.sources)}`}</Text>
        </View>
      </View>
    </View>
  );

  // Wide screens: the picture beside the headline, as on the Today page, so both are in view at once.
  const hero = wide ? (
    <View style={{ flexDirection: "row", gap: 36, alignItems: "flex-start" }}>
      <View style={{ flex: 1.15, minWidth: 0 }}>
        <Picture picture={pictureOf(article)} aspect={16 / 10} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: SPACE.lg }}>
        {header}
      </View>
    </View>
  ) : (
    <View style={{ gap: SPACE.lg }}>
      {header}
      <Picture picture={pictureOf(article)} aspect={narrow ? 3 / 2 : 16 / 10} />
    </View>
  );

  const story = (
    <View>
      {article.paragraphs.map((p, n) => (
        <View key={n}>
          {p.subhead ? (
            <View nativeID={`section-${n}`} style={{ marginTop: SPACE.xl, marginBottom: SPACE.md, gap: 8 }}>
              <View style={{ width: 28, height: 3, backgroundColor: colors.accent }} />
              <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: narrow ? 21 : 24, lineHeight: narrow ? 27 : 30, color: colors.ink }}>{p.subhead}</Text>
            </View>
          ) : null}
          <Text style={[body, { marginBottom: SPACE.lg + 2 }]}>
            {n === 0 && dateline ? <Text style={[body, { fontFamily: FONT.sansBold, fontSize: (body.fontSize ?? 19) - 3, letterSpacing: 0.5 }]}>{`${dateline} — `}</Text> : null}
            {p.text}
            {n === article.paragraphs.length - 1 ? <Text style={[body, { color: colors.accent }]}>{"  ■"}</Text> : null}
          </Text>
          {n === mapAt && article.map ? (
            <View style={[styles.aside, { borderColor: colors.line }]}>
              <Text variant="label" color="inkSoft" style={{ fontSize: 9.5 }}>
                Where it happened
              </Text>
              <Picture picture={{ art: article.map, kind: "map" }} compact />
            </View>
          ) : null}
          {n + 1 === pullAt && (
            <View style={[styles.pull, { borderLeftColor: colors.accent }]}>
              <Text style={{ fontFamily: FONT.displayItalic, fontSize: narrow ? 22 : 27, lineHeight: narrow ? 30 : 37, color: colors.ink }}>{article.pullQuote}</Text>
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
      {article.art && article.map ? (
        <View style={{ gap: SPACE.sm }}>
          <RailHead>Where it happened</RailHead>
          <Picture picture={{ art: article.map, kind: "map" }} compact />
        </View>
      ) : null}
      {sections.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          <RailHead>In this story</RailHead>
          {sections.map((x) => (
            <Pressable key={x.n} accessibilityRole="link" onPress={() => jumpTo(`section-${x.n}`)} hitSlop={4}>
              {(state) => (
                <Text style={{ fontFamily: FONT.serif, fontSize: 15, lineHeight: 21, color: (state as { hovered?: boolean }).hovered ? colors.accentInk : colors.ink }}>{x.title}</Text>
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
      <View style={{ gap: SPACE.lg }}>
        {back}
        {hero}
      </View>
      {wide ? (
        <View style={{ flexDirection: "row", gap: 56, alignItems: "flex-start", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.xl }}>
          <View style={{ flex: 1, minWidth: 0, maxWidth: 700, gap: SPACE.xxl }}>
            {story}
            {end}
          </View>
          <View style={[{ width: 320 }, sticky]}>{rail}</View>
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

/** Earlier issues, to read again. */
export function BackIssues({ current }: { current: string }) {
  const { colors } = useTheme();
  const { data } = useEditions();
  const earlier = (data ?? []).filter((e) => e.date !== current).slice(0, 8);
  if (!earlier.length) return null;
  return (
    <View style={{ gap: SPACE.md }}>
      <View style={[styles.stripHead, { borderTopColor: colors.rule, borderBottomColor: colors.line }]}>
        <Text style={{ fontFamily: FONT.serifBold, fontSize: 15, color: colors.ink }}>Earlier Papers</Text>
      </View>
      {earlier.map((e) => (
        <Link key={e.date} href={`/issue/${e.date}` as Href} asChild>
          <Pressable accessibilityRole="link" style={StyleSheet.flatten([styles.entry, { borderBottomColor: colors.line }])}>
            <Text variant="meta">{`No. ${e.issue}  ·  ${dateLine(e.date)}`}</Text>
            <Text style={{ fontFamily: FONT.serifBold, fontSize: 17, lineHeight: 22, color: colors.ink }}>{e.headline}</Text>
          </Pressable>
        </Link>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  folio: { flexDirection: "row", alignItems: "center", gap: SPACE.md, borderTopWidth: 1, borderBottomWidth: 3, paddingVertical: 5, marginTop: -SPACE.md },
  glance: { gap: SPACE.md, borderTopWidth: 3, padding: SPACE.lg, paddingTop: SPACE.md },
  navCell: { flex: 1, gap: 6, borderWidth: StyleSheet.hairlineWidth, padding: SPACE.lg },
  byline: { flexDirection: "row", alignItems: "center", gap: SPACE.md, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.md, marginTop: SPACE.sm },
  aside: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.md, marginBottom: SPACE.xl, gap: 6 },
  source: { flexDirection: "row", alignItems: "baseline", gap: SPACE.sm, paddingVertical: SPACE.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  stripHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: SPACE.md, borderTopWidth: 3, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  pull: { borderLeftWidth: 4, paddingLeft: SPACE.xl, paddingVertical: SPACE.sm, marginVertical: SPACE.md, marginBottom: SPACE.xl },
  entry: { gap: 4, paddingVertical: SPACE.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
