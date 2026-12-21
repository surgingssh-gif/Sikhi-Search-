import { Image } from "expo-image";
import { Link, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type TextStyle, type ViewStyle } from "react-native";
import { editionFileUrl, useCalendar, useEarlierEditions, useEditions, useNews, type Edition, type EditionArt, type EditionArticle, type EditionBrief, type EditionParagraph, type EditionSource } from "@/lib/api";
import { mayIllustrate } from "@ask-sikhi/core/rules";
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

type PictureOf = { art: EditionArt; kind: "photo" | "illustration" | "map"; credit?: string };
/**
 * The article's picture: a licensed photograph of the place it names; for a
 * good-news feature without one, a labelled AI illustration; or its map.
 * News of events never carries an illustration.
 */
const pictureOf = (article: EditionArticle): PictureOf | null =>
  article.photo
    ? { art: article.photo, kind: "photo", credit: article.photo.credit }
    : article.art && mayIllustrate(article)
      ? { art: article.art, kind: "illustration" }
      : article.map
        ? { art: article.map, kind: "map" }
        : null;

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
/** Headlines wrap in even lines on the web, rather than leaving one word alone on the last. */
const BALANCE = (Platform.OS === "web" ? { textWrap: "balance" } : {}) as TextStyle;

function useColumnType(size: number, justify = true): TextStyle {
  const { colors } = useTheme();
  const web = Platform.OS === "web" ? ({ textAlign: justify ? "justify" : "left", hyphens: "auto", WebkitHyphens: "auto" } as TextStyle) : null;
  return { fontFamily: FONT.serif, fontSize: size, lineHeight: Math.round(size * 1.6), color: colors.ink, ...web };
}

/**
 * An illustration or a map, with its caption and credit under a hairline,
 * as a newspaper prints them. Leaves itself out if the file won't load.
 */
function Picture({ picture, compact = false, bare = false, aspect }: { picture: PictureOf | null; compact?: boolean; bare?: boolean; aspect?: number }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!picture || failed) return null;
  const { art, kind } = picture;
  return (
    <View style={{ gap: 5 }}>
      <View style={{ width: "100%", aspectRatio: aspect ?? (kind === "map" ? 1200 / 750 : 3 / 2), backgroundColor: colors.sunken, overflow: "hidden" }}>
        <Image source={editionFileUrl(art.file)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={250} accessibilityLabel={art.alt} onError={() => setFailed(true)} />
      </View>
      {!bare && kind === "photo" && (
        <Text style={{ fontFamily: FONT.sans, fontSize: 11, lineHeight: 15, color: colors.inkFaint }}>
          {compact ? picture.credit : `${art.caption} ${picture.credit}`}
        </Text>
      )}
      {!bare && kind !== "photo" && <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: SPACE.md }}>
        {!compact && kind === "illustration" ? (
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: 12.5, lineHeight: 17, color: colors.inkSoft, flex: 1 }}>{art.caption}</Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Text variant="meta" color="inkFaint" style={{ fontSize: 9, letterSpacing: 0.4, textTransform: "uppercase" }}>
          {kind === "map" ? "Map: Sikhe · Natural Earth" : "Illustration: AI-generated for Sikhe"}
        </Text>
      </View>}
    </View>
  );
}

/** The section and, where there is one, the place: "JUSTICE · MOHALI". */
function Kicker({ article, art, center }: { article: EditionArticle; art: Art; center?: boolean }) {
  const place = article.map?.caption?.toUpperCase() ?? datelineOf(article, art);
  return (
    <Text variant="label" color={article.tone === "good" ? "accentInk" : "danger"} style={[{ fontSize: 10, letterSpacing: 0.9 }, center && { textAlign: "center" }]}>
      {article.kicker}
      {place ? <Text variant="label" color="inkFaint" style={{ fontSize: 10, letterSpacing: 0.9 }}>{`  ·  ${place}`}</Text> : null}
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
function Columns({ children, gap = 14, style, weights, rules = true }: { children: ReactNode[]; gap?: number; style?: ViewStyle; weights?: number[]; rules?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: "row", alignItems: "stretch" }, style]}>
      {children.map((c, n) => (
        <View key={n} style={[{ flex: weights?.[n] ?? 1, minWidth: 0 }, n > 0 && (rules ? { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line, paddingLeft: gap, marginLeft: gap } : { marginLeft: gap })]}>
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
function Grid<T>({ items, perRow, render, keyOf, boxed = false }: { items: T[]; perRow: number; render: (item: T) => ReactNode; keyOf: (item: T) => string; boxed?: boolean }) {
  const { colors } = useTheme();
  const rows = Array.from({ length: Math.ceil(items.length / perRow) }, (_, r) => items.slice(r * perRow, r * perRow + perRow));
  return (
    <View style={{ gap: boxed ? 14 : SPACE.xl }}>
      {rows.map((row, r) => (
        <Columns key={r} rules={!boxed} gap={boxed ? 16 : perRow > 1 ? 18 : 14} style={r > 0 && !boxed ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.xl } : undefined}>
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
        boxed
        render={(b) => (
          // A framed box with its section as a small tab on the top edge.
          <View style={{ flex: 1, paddingTop: 9 }}>
            <Pressable
              accessibilityRole="link"
              onPress={() => openStory(b.source)}
              style={{ flex: 1, gap: 4, padding: SPACE.md, paddingTop: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.inkFaint, borderRadius: 2, backgroundColor: colors.surface }}
            >
              <View style={{ position: "absolute", top: -9, left: 12, backgroundColor: colors.ink, borderRadius: 1, paddingHorizontal: 6, paddingVertical: 3 }}>
                <Text variant="label" style={{ fontSize: 9, color: colors.surface }}>
                  {b.kicker}
                </Text>
              </View>
              <Text style={[{ fontFamily: FONT.headline, fontSize: 15.5, lineHeight: 20, color: colors.ink }, BALANCE]}>{b.headline}</Text>
              <Text style={{ fontFamily: FONT.serif, fontSize: 13, lineHeight: 18, color: colors.inkSoft }} numberOfLines={4}>{b.text}</Text>
              <Text variant="meta" color="inkFaint" style={{ fontSize: 10.5 }}>{`${outletName(b.source.outlet)} ›`}</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

/** How many stories the front page shows. */
const FRONT = 7;

/**
 * The front page's stories: the day's own, then, to make six, the latest from
 * the issues before it. Only stories with our own illustration, so every card
 * looks alike, and never one about the same thing twice.
 */
export function frontStories(edition: Edition, earlier: Edition[]): { edition: Edition; article: EditionArticle }[] {
  const out: { edition: Edition; article: EditionArticle }[] = [];
  const seen = new Set<string>();
  for (const e of [edition, ...earlier]) {
    for (const article of e.articles) {
      if (out.length >= FRONT) return out;
      const ids = article.sources.map((s) => s.id);
      if (ids.some((id) => seen.has(id)) || out.some((o) => o.article.slug === article.slug)) continue;
      ids.forEach((id) => seen.add(id));
      out.push({ edition: e, article });
    }
  }
  return out;
}

/**
 * The front page of one day's paper, in three parts that read the same at
 * every width: the lead story with its picture, the day's other stories as
 * cards of one shape, and the briefs.
 */
export function Magazine({ edition }: { edition: Edition }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const narrow = width < NARROW;
  const art = useSourceArt();
  const earlier = useEarlierEditions(edition.date);
  if (!edition.articles.length) return null;
  // Six stories, all the same size and all illustrated: the day's own, topped up from the issues before.
  const front = frontStories(edition, earlier);

  return (
    <View style={{ gap: SPACE.xl }}>
      <AdaptiveFront front={front} art={art} wide={wide} narrow={narrow} />
      {edition.briefs.length > 0 && <BriefsStrip briefs={edition.briefs} perRow={narrow ? 1 : wide ? 4 : 2} />}
      <Text variant="meta" color="inkFaint" style={{ textAlign: "center", fontSize: 10 }}>
        Every story in this paper is written by AI from the publishers&apos; own reporting, which each one lists and links. Photographs are library photographs of the places named, from Wikimedia Commons, credited where they appear; never of the events themselves. The few illustrations are made by AI for features and labelled as such.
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
  const size = wide ? 18.5 : 19;
  const text = 13.5;
  const type = useColumnType(text, false);
  return (
    <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start" }}>
      <Link href={articleHref(edition.date, article.slug)} asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={article.headline} style={{ width: wide ? 190 : 220 }}>
          <Picture picture={pictureOf(article)} compact bare aspect={16 / 10} />
        </Pressable>
      </Link>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Kicker article={article} art={art} />
        <Link href={articleHref(edition.date, article.slug)} asChild>
          <Pressable accessibilityRole="link">
            {(state) => (
              <Text accessibilityRole="header" style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.22), letterSpacing: -0.12, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={2}>
                {article.headline}
              </Text>
            )}
          </Pressable>
        </Link>
        <Text style={{ fontFamily: FONT.displayItalic, fontSize: 14, lineHeight: 19, color: colors.inkSoft }} numberOfLines={2}>
          {article.dek}
        </Text>
        <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.6, textTransform: "uppercase" }}>
          {`By Sikhe  ·  ${article.readMinutes} min read`}
        </Text>
        {article.paragraphs[0] && (
          <Text style={type} numberOfLines={2}>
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
// ——— The adaptive front page ———
// Each story is placed by its rank in the paper and by the picture it has:
// a licensed photograph of the place the story names, a labelled AI
// illustration (only for good-news features, never for news events), or none.

type FrontImage = { kind: "photo"; file: string; alt: string; credit: string } | { kind: "concept"; file: string; alt: string } | null;
type FrontStory = { edition: Edition; article: EditionArticle };

/** A story's picture on the front page: its photograph, or for a feature a labelled illustration. Never a map. */
function imageOf(article: EditionArticle): FrontImage {
  if (article.photo) return { kind: "photo", file: article.photo.file, alt: article.photo.alt, credit: `${article.photo.caption} ${article.photo.credit}` };
  if (article.art && mayIllustrate(article)) return { kind: "concept", file: article.art.file, alt: article.art.alt };
  return null;
}

function FrontPicture({ image, aspect }: { image: NonNullable<FrontImage>; aspect: number }) {
  const { colors } = useTheme();
  const credit: TextStyle = { fontFamily: FONT.sans, fontSize: 10.5, lineHeight: 14, color: colors.inkFaint };
  return (
    <View style={{ gap: 5, marginBottom: 4 }}>
      <Image source={editionFileUrl(image.file)} style={{ width: "100%", aspectRatio: aspect, backgroundColor: colors.sunken }} contentFit="cover" transition={250} accessibilityLabel={image.alt} />
      <Text style={credit} numberOfLines={2}>
        {image.kind === "photo" ? image.credit : "Illustration: AI-generated for Sikhe. Not a photograph."}
      </Text>
    </View>
  );
}

/** The meta line under a headline. */
function FrontByline({ article }: { article: EditionArticle }) {
  return (
    <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.6, textTransform: "uppercase" }}>
      {`By Sikhe  ·  ${article.readMinutes} min read`}
    </Text>
  );
}

function Headline({ article, size, hovered, lines = 4 }: { article: EditionArticle; size: number; hovered: boolean; lines?: number }) {
  const { colors } = useTheme();
  const big = size >= 30;
  return (
    <Text accessibilityRole="header" numberOfLines={lines} style={[{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * (big ? 1.1 : 1.22)), letterSpacing: big ? -0.022 * size : -0.12, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }, BALANCE]}>
      {article.headline}
    </Text>
  );
}

function Dek({ article, size, lines }: { article: EditionArticle; size: number; lines: number }) {
  const { colors } = useTheme();
  return (
    <Text numberOfLines={lines} style={{ fontFamily: FONT.displayItalic, fontSize: size, lineHeight: Math.round(size * 1.48), color: colors.inkSoft }}>
      {article.dek}
    </Text>
  );
}

/** The opening paragraph, with the dateline run in. */
function Opening({ article, art, paragraph = 0, lines, dateline = true }: { article: EditionArticle; art: Art; paragraph?: number; lines: number; dateline?: boolean }) {
  const type = useColumnType(14.5, false);
  const p = article.paragraphs[paragraph];
  if (!p) return null;
  const place = dateline ? datelineOf(article, art) : null;
  return (
    <Text style={type} numberOfLines={lines}>
      {place ? <Text style={[type, { fontFamily: FONT.sansBold, fontSize: 12, letterSpacing: 0.4 }]}>{`${place} — `}</Text> : null}
      {p.text}
    </Text>
  );
}

/** A story's link wrapper, passing the hover state down. */
function StoryLink({ story, children }: { story: FrontStory; children: (hovered: boolean) => ReactNode }) {
  return (
    <Link href={articleHref(story.edition.date, story.article.slug)} asChild>
      <Pressable accessibilityRole="link" style={{ gap: 8 }}>
        {(state) => children(!!(state as { hovered?: boolean }).hovered)}
      </Pressable>
    </Link>
  );
}

/** The lead: led by its photograph when it has a good one, otherwise by its type. */
function LeadStory({ story, art, wide, narrow, image }: { story: FrontStory; art: Art; wide: boolean; narrow: boolean; image: FrontImage }) {
  const { colors } = useTheme();
  const { article, edition } = story;
  if (image) {
    return (
      <View style={{ gap: SPACE.md }}>
        <StoryLink story={story}>
          {(hovered) => (
            <>
              <FrontPicture image={image} aspect={16 / 9} />
              <Kicker article={article} art={art} />
              <Headline article={article} size={narrow ? 28 : 34} hovered={hovered} />
              <Dek article={article} size={narrow ? 16 : 17} lines={3} />
            </>
          )}
        </StoryLink>
        <FrontByline article={article} />
        {!narrow && <Opening article={article} art={art} lines={5} />}
      </View>
    );
  }
  // No photograph worth running: a bigger headline and the story's opening set in two columns carry the page.
  return (
    <View style={{ gap: SPACE.md }}>
      <StoryLink story={story}>
        {(hovered) => (
          <>
            <Kicker article={article} art={art} />
            <Headline article={article} size={narrow ? 30 : wide ? 44 : 38} hovered={hovered} lines={5} />
            <Dek article={article} size={narrow ? 17 : 20} lines={4} />
          </>
        )}
      </StoryLink>
      <FrontByline article={article} />
      {narrow ? (
        <Opening article={article} art={art} lines={6} />
      ) : (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md }}>
          <Columns gap={24}>
            {[0, 1].map((col) => {
              const shown = Math.min(article.paragraphs.length, 6);
              const half = Math.ceil(shown / 2);
              const range = col === 0 ? [0, half] : [half, shown];
              return (
                <View key={col} style={{ gap: SPACE.md }}>
                  {Array.from({ length: range[1]! - range[0]! }, (_, n) => range[0]! + n).map((i) => (
                    <Opening key={i} article={article} art={art} paragraph={i} lines={9} dateline={i === 0} />
                  ))}
                </View>
              );
            })}
          </Columns>
        </View>
      )}
      <View style={{ paddingTop: 2 }}>
        <Jump edition={edition} article={article} />
      </View>
    </View>
  );
}

/** A story beside the lead: a picture and headline, or a headline and summary. */
function RailStory({ story, art, image }: { story: FrontStory; art: Art; image: FrontImage }) {
  const { article } = story;
  return (
    <View style={{ gap: SPACE.md }}>
      <StoryLink story={story}>
        {(hovered) => (
          <>
            {image && <FrontPicture image={image} aspect={3 / 2} />}
            <Kicker article={article} art={art} />
            <Headline article={article} size={image ? 20 : 22} hovered={hovered} />
            <Dek article={article} size={14} lines={image ? 2 : 4} />
          </>
        )}
      </StoryLink>
      <FrontByline article={article} />
    </View>
  );
}

/** A story in the row below. Without a picture it carries more of its text, so the row reads evenly. */
function RowStory({ story, art, narrow, mixed, image }: { story: FrontStory; art: Art; narrow: boolean; mixed: boolean; image: FrontImage }) {
  const { article } = story;
  return (
    <View style={{ gap: SPACE.md, flex: 1 }}>
      <StoryLink story={story}>
        {(hovered) => (
          <>
            {image && <FrontPicture image={image} aspect={3 / 2} />}
            <Kicker article={article} art={art} />
            <Headline article={article} size={narrow ? 22 : image ? 18 : 20} hovered={hovered} />
            <Dek article={article} size={13.5} lines={image ? 2 : 4} />
          </>
        )}
      </StoryLink>
      <FrontByline article={article} />
      {!image && mixed && !narrow && <Opening article={article} art={art} lines={7} />}
    </View>
  );
}

/** One story given the whole width: picture or opening beside the headline. */
function WideStory({ story, art, image }: { story: FrontStory; art: Art; image: FrontImage }) {
  const { article } = story;
  return (
    <Columns gap={18} weights={[1, 1]}>
      <StoryLink story={story}>
        {(hovered) => (
          <>
            <Kicker article={article} art={art} />
            <Headline article={article} size={26} hovered={hovered} />
            <Dek article={article} size={15} lines={3} />
          </>
        )}
      </StoryLink>
      {image ? <FrontPicture image={image} aspect={16 / 9} /> : <Opening article={article} art={art} lines={8} />}
    </Columns>
  );
}

/**
 * The front page, arranged from what the day brings. The lead is the paper's
 * first story; if it has no photograph, the next pictured story moves up
 * beside it so the top of the page still has an image. The rest run in one
 * row whose width follows how many there are.
 */
function AdaptiveFront({ front, art, wide, narrow }: { front: FrontStory[]; art: Art; wide: boolean; narrow: boolean }) {
  const { colors } = useTheme();
  const key = (f: FrontStory) => `${f.edition.date}/${f.article.slug}`;
  // Photographs wherever a good one exists; at most one labelled illustration on the page, so they never repeat.
  const pictures = new Map<FrontStory, FrontImage>();
  let illustrated = false;
  for (const f of front) {
    const image = imageOf(f.article);
    if (image?.kind === "concept" && illustrated) pictures.set(f, null);
    else {
      if (image?.kind === "concept") illustrated = true;
      pictures.set(f, image);
    }
  }
  const imageOf_ = (f: FrontStory) => pictures.get(f) ?? null;
  const [lead, ...others] = front;
  if (!lead) return null;
  const rule: ViewStyle = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.xl };

  if (!wide) {
    return (
      <View style={{ gap: SPACE.xl }}>
        <LeadStory story={lead} art={art} wide={false} narrow={narrow} image={imageOf_(lead)} />
        <View style={rule}>
          <Grid items={others} perRow={narrow ? 1 : 2} keyOf={key} render={(f) => <RowStory story={f} art={art} narrow={narrow} mixed={!narrow} image={imageOf_(f)} />} />
        </View>
      </View>
    );
  }

  // Beside the lead: two of the next three stories. When the lead has no picture, the best-pictured
  // of them goes first (a photograph before an illustration) so the top of the page has one image,
  // and the other is a text story, so the column stays no taller than the lead.
  const candidates = others.slice(0, 3);
  const kind = (f: FrontStory) => imageOf_(f)?.kind;
  const pictured = candidates.find((f) => kind(f) === "photo") ?? candidates.find((f) => kind(f) === "concept");
  const rail = !imageOf_(lead) && pictured ? [pictured, candidates.find((f) => f !== pictured && !kind(f)) ?? candidates.find((f) => f !== pictured)!].filter(Boolean) : candidates.slice(0, 2);
  const rest = others.filter((f) => !rail.includes(f));
  const mixed = rest.some((f) => imageOf_(f)) && rest.some((f) => !imageOf_(f));

  return (
    <View style={{ gap: SPACE.xl }}>
      <Columns gap={22} weights={[2, 1]}>
        <LeadStory story={lead} art={art} wide narrow={false} image={imageOf_(lead)} />
        <View style={{ gap: SPACE.lg }}>
          {rail.map((f, n) => (
            <View key={key(f)} style={n > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg } : undefined}>
              <RailStory story={f} art={art} image={imageOf_(f)} />
            </View>
          ))}
        </View>
      </Columns>
      {rest.length > 0 && (
        <View style={rule}>
          {rest.length === 1 ? (
            <WideStory story={rest[0]!} art={art} image={imageOf_(rest[0]!)} />
          ) : (
            <Grid items={rest} perRow={Math.min(rest.length, 4)} keyOf={key} render={(f) => <RowStory story={f} art={art} narrow={false} mixed={mixed} image={imageOf_(f)} />} />
          )}
        </View>
      )}
    </View>
  );
}

function StoryCard({ edition, article, art, narrow, compact = false, variant }: { edition: Edition; article: EditionArticle; art: Art; narrow: boolean; compact?: boolean; variant?: "lead" | "side" }) {
  const { colors } = useTheme();
  const dateline = datelineOf(article, art);
  const lead = variant === "lead";
  const side = variant === "side";
  const picture = pictureOf(article);
  const pictured = !!picture;
  const size = lead ? 31 : narrow ? 22 : compact ? 17 : 19;
  const text = narrow ? 16 : 14.5;
  const type = useColumnType(text, false);
  return (
    <View style={{ flex: 1, gap: SPACE.sm }}>
      <Link href={articleHref(edition.date, article.slug)} asChild>
        <Pressable accessibilityRole="link" style={{ gap: 7 }}>
          {(state) => (
            <>
              {picture && (
                <View style={{ marginBottom: 4 }}>
                  <Picture picture={picture} compact aspect={lead ? 16 / 9 : 3 / 2} />
                </View>
              )}
              <Kicker article={article} art={art} />
              <Text accessibilityRole="header" style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * (lead ? 1.12 : 1.22)), letterSpacing: lead ? -0.5 : -0.12, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={3}>
                {article.headline}
              </Text>
              {(!side || !pictured) && (
                <Text style={{ fontFamily: FONT.displayItalic, fontSize: lead ? 17 : compact ? 13.5 : 14.5, lineHeight: lead ? 25 : compact ? 18.5 : 20, color: colors.inkSoft }} numberOfLines={lead ? 3 : !pictured ? 4 : compact ? 2 : 3}>
                  {article.dek}
                </Text>
              )}
            </>
          )}
        </Pressable>
      </Link>
      <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.6, textTransform: "uppercase" }}>
        {`By Sikhe  ·  ${article.readMinutes} min read`}
      </Text>
      {!narrow && (!compact || (lead && !pictured)) && article.paragraphs[0] && (
        <Text style={type} numberOfLines={lead && !pictured ? 7 : 5}>
          {dateline ? <Text style={[type, { fontFamily: FONT.sansBold, fontSize: text - 2.5, letterSpacing: 0.4 }]}>{`${dateline} — `}</Text> : null}
          {article.paragraphs[0].text}
        </Text>
      )}
      {!compact && (
        <View style={{ marginTop: "auto", paddingTop: 2 }}>
          <Jump edition={edition} article={article} />
        </View>
      )}
    </View>
  );
}

/**
 * One of the paper's stories on its own page, laid out the way a good news
 * site lays out an article: everything in one centred reading column (the
 * section, headline, summary and byline), the picture wider than the text,
 * then the key points, the story, its sources, and the next story. Nothing
 * runs beside the text, so the eye has one place to go.
 */
export function ArticlePage({ edition, article }: { edition: Edition; article: EditionArticle }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const wide = width >= WIDE;
  const art = useSourceArt();
  const dateline = datelineOf(article, art);
  const size = narrow ? 30 : 42;
  const body: TextStyle = { fontFamily: FONT.serif, fontSize: narrow ? 18 : 20, lineHeight: narrow ? 30 : 34, color: colors.ink };
  const column: ViewStyle = { width: "100%", maxWidth: 860, alignSelf: "center" };
  // The pull quote after the third paragraph in long enough stories; the map after the fourth when the story also has an illustration.
  const pullAt = article.pullQuote && article.paragraphs.length >= 6 ? 3 : -1;
  const mapAt = article.art && article.map ? Math.min(4, article.paragraphs.length - 1) : -1;
  const at = edition.articles.indexOf(article);
  const next = edition.articles[at + 1] ?? (at > 0 ? edition.articles[0] : undefined);
  const others = edition.articles.filter((a) => a.slug !== article.slug && a !== next);
  const points = article.keyPoints ?? [];
  const label: TextStyle = { fontFamily: FONT.sansBold, fontSize: 11, letterSpacing: 0.9, textTransform: "uppercase" };
  // Laptop and tablet: the picture with the key points in a box beside it.
  const picture = pictureOf(article);
  const beside = !narrow && !!picture && points.length > 0;
  // The picture is cropped to end level with the key points box, however long the points run.
  const [row, setRow] = useState({ picW: 0, boxH: 0 });
  const CAPTION = 40;
  const besideAspect = row.picW && row.boxH > CAPTION + 120 ? Math.min(1.8, Math.max(1.05, row.picW / (row.boxH - CAPTION))) : 1.4;

  const paragraph = (p: EditionParagraph, n: number) => (
    <View key={n}>
      {p.subhead ? (
        <Text accessibilityRole="header" style={{ fontFamily: FONT.headline, fontSize: narrow ? 21 : 23, lineHeight: narrow ? 27 : 30, color: colors.ink, marginTop: SPACE.lg, marginBottom: SPACE.md }}>
          {p.subhead}
        </Text>
      ) : null}
      <Text style={[body, { marginBottom: SPACE.xl }]}>
        {n === 0 && dateline ? <Text style={[body, { fontFamily: FONT.sansBold, fontSize: (body.fontSize ?? 19) - 3, letterSpacing: 0.5 }]}>{`${dateline} — `}</Text> : null}
        {p.text}
      </Text>
      {n + 1 === pullAt && (
        <View style={{ borderTopWidth: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderTopColor: colors.ink, borderBottomColor: colors.line, paddingVertical: SPACE.xl, marginTop: SPACE.sm, marginBottom: SPACE.xxl }}>
          <Text style={{ fontFamily: FONT.serifBold, fontSize: narrow ? 22 : 26, lineHeight: narrow ? 30 : 35, color: colors.ink }}>{article.pullQuote}</Text>
        </View>
      )}
      {n === mapAt && article.map ? (
        <View style={{ marginTop: SPACE.sm, marginBottom: SPACE.xxl }}>
          <Picture picture={{ art: article.map, kind: "map" }} compact />
        </View>
      ) : null}
    </View>
  );

  const keyPoints = (inRow: boolean) => points.length > 0 && (
    <View style={{ backgroundColor: colors.sunken, borderRadius: 6, padding: narrow ? SPACE.lg : SPACE.xl, gap: SPACE.md, marginBottom: inRow ? 0 : SPACE.xxl, flex: inRow ? 1 : undefined }}>
      <Text style={[label, { color: colors.ink }]}>Key points</Text>
      {points.map((p, n) => (
        <View key={n} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent, marginTop: 10 }} />
          <Text style={{ fontFamily: FONT.serif, fontSize: inRow ? 15.5 : 16.5, lineHeight: inRow ? 22 : 24, color: colors.ink, flex: 1 }}>{p}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <View style={{ width: "100%", maxWidth: 1000, alignSelf: "center", gap: narrow ? SPACE.xl : SPACE.xxxl }}>
      <View style={[column, { gap: SPACE.lg }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Link href={`/issue/${edition.date}` as Href} asChild>
            <Pressable accessibilityRole="link" hitSlop={6}>
              <Text style={[label, { color: colors.inkSoft }]}>{"Today's paper"}</Text>
            </Pressable>
          </Link>
          <Text style={[label, { color: colors.inkFaint }]}>›</Text>
          <Text style={[label, { color: article.tone === "good" ? colors.accentInk : colors.danger }]}>{article.kicker}</Text>
        </View>
        <Text accessibilityRole="header" style={[{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.12), letterSpacing: narrow ? -0.3 : -0.8, color: colors.ink }, BALANCE]}>
          {article.headline}
        </Text>
        <Text style={{ fontFamily: FONT.serif, fontSize: narrow ? 18 : 20.5, lineHeight: narrow ? 26 : 29, color: colors.inkSoft }}>{article.dek}</Text>
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md, marginTop: SPACE.xs, gap: 3 }}>
          <Text style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.inkSoft }}>
            <Text style={{ fontFamily: FONT.sansBold, color: colors.ink }}>By Sikhe</Text>
            {`   ${dateLine(edition.date)}   ·   ${article.readMinutes} min read`}
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>{`Written by AI from the reporting of ${outlets(article.sources)}.`}</Text>
        </View>
      </View>

      {beside ? (
        <View style={[column, { flexDirection: "row", gap: SPACE.xl, alignItems: "stretch" }]}>
          <View style={{ flex: 1.25, minWidth: 0 }} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); setRow((r) => (r.picW === w ? r : { ...r, picW: w })); }}>
            <Picture picture={picture} aspect={besideAspect} />
          </View>
          <View style={{ flex: 1, minWidth: 0, alignSelf: "flex-start" }} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setRow((r) => (r.boxH === h ? r : { ...r, boxH: h })); }}>{keyPoints(true)}</View>
        </View>
      ) : picture ? (
        <View style={column}>
          <Picture picture={picture} aspect={narrow ? 3 / 2 : 16 / 10} />
        </View>
      ) : null}

      <View style={column}>
        {!beside && keyPoints(false)}
        {article.paragraphs.map((p, n) => paragraph(p, n))}

        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.xl, marginTop: SPACE.md, gap: SPACE.md }}>
          <Text style={[label, { color: colors.ink }]}>{`Sources  ·  ${article.sources.length}`}</Text>
          <View>
            {article.sources.map((src, n) => (
              <Pressable key={src.id} accessibilityRole="link" onPress={() => openStory(src)} style={{ flexDirection: "row", gap: SPACE.md, paddingVertical: SPACE.sm }}>
                {(state) => (
                  <>
                    <Text style={{ fontFamily: FONT.sans, fontSize: 13, lineHeight: 19, color: colors.inkFaint, width: 18 }}>{`${n + 1}.`}</Text>
                    <Text style={{ flex: 1, fontFamily: FONT.sans, fontSize: 13.5, lineHeight: 19, color: colors.inkSoft }}>
                      <Text style={{ fontFamily: FONT.sansBold, color: colors.ink }}>{outletName(src.outlet)}</Text>
                      {"  "}
                      <Text style={{ textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>{src.title}</Text>
                    </Text>
                  </>
                )}
              </Pressable>
            ))}
          </View>
          <Text style={{ fontFamily: FONT.sans, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>
            Sikhe wrote this story with AI from the reporting above. A checker removes any sentence whose numbers or quotations aren&apos;t in its sources.
          </Text>
        </View>

        {next && (
          <Link href={articleHref(edition.date, next.slug)} asChild>
            <Pressable accessibilityRole="link" style={{ marginTop: SPACE.xxl, borderTopWidth: 2, borderTopColor: colors.ink, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingVertical: SPACE.lg, flexDirection: "row", alignItems: "center", gap: SPACE.lg }}>
              {(state) => (
                <>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={[label, { color: colors.accentInk }]}>Next story</Text>
                    <Text style={{ fontFamily: FONT.headline, fontSize: narrow ? 20 : 23, lineHeight: narrow ? 26 : 29, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>{next.headline}</Text>
                  </View>
                  <Text style={{ fontFamily: FONT.serif, fontSize: 30, color: colors.inkFaint }}>›</Text>
                </>
              )}
            </Pressable>
          </Link>
        )}
      </View>

      {others.length > 0 && (
        <View style={{ gap: SPACE.lg }}>
          <SectionHead title="More from today" />
          <Stack items={others} render={(x) => (narrow ? <StoryCard edition={edition} article={x} art={art} narrow /> : <StoryRow edition={edition} article={x} art={art} wide={wide} />)} />
        </View>
      )}
    </View>
  );
}

/** Earlier issues, to read again. */
export function BackIssues({ current }: { current: string }) {
  const { colors } = useTheme();
  const { data } = useEditions();
  const wide = useWindowDimensions().width >= WIDE;
  const earlier = (data ?? []).filter((e) => e.date !== current).slice(0, 10);
  if (!earlier.length) return null;
  // Two columns on a wide screen: down the first, then the second.
  const half = wide ? Math.ceil(earlier.length / 2) : earlier.length;
  const cols = [earlier.slice(0, half), earlier.slice(half)].filter((c) => c.length);
  return (
    <View style={{ gap: SPACE.md }}>
      <View style={[styles.stripHead, { borderTopColor: colors.rule, borderBottomColor: colors.line }]}>
        <Text style={{ fontFamily: FONT.serifBold, fontSize: 15, color: colors.ink }}>Earlier Papers</Text>
      </View>
      <View style={{ flexDirection: "row", gap: SPACE.xl }}>
        {cols.map((col, n) => (
          <View key={n} style={{ flex: 1, minWidth: 0 }}>
            {col.map((e) => (
              <Link key={e.date} href={`/issue/${e.date}` as Href} asChild>
                <Pressable accessibilityRole="link" style={StyleSheet.flatten([styles.entry, { borderBottomColor: colors.line }])}>
                  <Text variant="meta" style={{ fontSize: 10.5 }}>{`No. ${e.issue}  ·  ${dateLine(e.date)}`}</Text>
                  <Text style={{ fontFamily: FONT.headline, fontSize: 15, lineHeight: 20, color: colors.ink }} numberOfLines={2}>{e.headline}</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        ))}
      </View>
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
  entry: { gap: 2, paddingVertical: SPACE.sm, borderBottomWidth: StyleSheet.hairlineWidth },
});
