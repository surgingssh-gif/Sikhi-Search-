import { Image } from "expo-image";
import { Link, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type TextStyle, type ViewStyle } from "react-native";
import { editionFileUrl, useCalendar, useEarlierEditions, useEditions, useNews, type Edition, type EditionArt, type EditionArticle, type EditionBrief, type EditionParagraph, type EditionSource } from "@/lib/api";
import { mayIllustrate } from "@ask-sikhi/core/rules";
import { openStory } from "@/lib/stories";
import { PREVIEW_ART, previewLayout, previewLead, previewOn, type PreviewArt } from "@/lib/preview-art";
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

/** How many stories the front page shows. */
const FRONT = 8;

/** A summary cut to about `max` words, ending at a sentence where one ends close enough. */
function clampWords(text: string, max: number) {
  const words = text.trim().split(/\s+/);
  if (words.length <= max) return text.trim();
  const cut = words.slice(0, max).join(" ");
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  if (stop > cut.length * 0.6) return cut.slice(0, stop + 1);
  return `${cut.replace(/[,;:—-]+$/, "")}…`;
}

// Where a story happens, for the page's mix: most readers are in the United States and Canada.
type Region = "na" | "diaspora" | "punjab" | "sikhi";
const NORTH_AMERICA = /\b(canada|canadian|ontario|toronto|brampton|mississauga|surrey|vancouver|british columbia|alberta|calgary|edmonton|winnipeg|manitoba|windsor|ottawa|montreal|quebec|united states|u\.s\.|usa|america|american|california|new york|new jersey|washington|texas|indiana|connecticut|yuba city|fresno|sacramento|seattle|michigan|ohio|illinois|chicago|virginia|maryland|massachusetts|wisconsin|pennsylvania|florida|miami|senate|senator|trump|carney|truckers?|cdl)\b/i;
const WIDER_DIASPORA = /\b(united kingdom|uk|britain|british|england|london|birmingham|leicester|wolverhampton|slough|southall|hayes|gravesend|coventry|bedworth|warwickshire|scotland|glasgow|wales|australia|melbourne|sydney|brisbane|perth|adelaide|new zealand|auckland|europe|italy|germany|france|belgium|netherlands|norway|austria|switzerland|swiss|spain|ireland|malaysia|singapore|kenya|hong kong|dubai|philippines|thailand|fiji)\b/i;
const SIKHI = /akal takht|sgpc|jathedar|takht|gurpurab|shaheedi|panth|gurbani|guru /i;

function regionOf(kicker: string, text: string): Region {
  if (NORTH_AMERICA.test(text) || /\bUS\b/.test(text)) return "na";
  if (WIDER_DIASPORA.test(text)) return "diaspora";
  if (/heritage|history|culture|faith|gurbani|arts?$|music|literature|celebration/i.test(kicker) || SIKHI.test(text)) return "sikhi";
  return "punjab";
}

/** How a story weighs for the front: its place in its own issue, its age, and where it happened. */
const REGION_WEIGHT: Record<Region, number> = { na: -1.5, diaspora: -0.75, sikhi: 0, punjab: 1 };
/** The page's mix of the eight main stories, about 45/25/20/10. A guide: the rest fill by weight. */
const REGION_MIX: Record<Region, number> = { na: 4, diaspora: 2, punjab: 1, sikhi: 1 };

/** Days from `b` to `a`, both YYYY-MM-DD. */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000);
const articleText = (a: EditionArticle) => `${a.sources.map((s) => s.place ?? "").join(" ")} ${a.headline}`;

/**
 * The front page's main stories. The lead is the day's cover, chosen for its
 * importance. The others come from the last three days' issues, weighed by
 * their place in their issue, their age and where they happened, so most are
 * from the United States, Canada and the wider diaspora; Punjab stories that
 * matter abroad still make it, and routine ones are left to the Punjab section.
 * Never one about the same thing twice, and the newest telling of a story wins.
 */
export function frontStories(edition: Edition, earlier: Edition[]): { edition: Edition; article: EditionArticle }[] {
  type Candidate = { edition: Edition; article: EditionArticle; weight: number; region: Region; age: number; position: number };
  const candidates: Candidate[] = [];
  for (const e of [edition, ...earlier]) {
    const age = daysBetween(edition.date, e.date);
    if (age > 5) continue;
    e.articles.forEach((article, position) => {
      const region = regionOf(article.kicker, articleText(article));
      // The grid is a grid of pictures: a story with one weighs well ahead of one without.
      candidates.push({ edition: e, article, region, age, position, weight: position + age * 2 + REGION_WEIGHT[region] + (imageOf(article) ? 0 : 3) });
    });
  }
  const [cover, ...all] = candidates;
  // Recent: the last three days. Up to five days old, only a diaspora story its issue led with or close to it.
  const others = all.filter((c) => c.age <= 2);
  const significant = all.filter((c) => c.age > 2 && c.position <= 2 && (c.region === "na" || c.region === "diaspora"));
  if (!cover) return [];
  others.sort((x, y) => x.weight - y.weight);
  const out: Candidate[] = [cover];
  const count: Record<Region, number> = { na: 0, diaspora: 0, punjab: 0, sikhi: 0 };
  count[cover.region]++;
  const seen = new Set(cover.article.sources.map((s) => s.id));
  const fits = (c: Candidate) => {
    const ids = c.article.sources.map((s) => s.id);
    return !ids.some((id) => seen.has(id)) && !out.some((o) => o.article.slug === c.article.slug || sameStory(o.article.headline, c.article.headline));
  };
  const add = (c: Candidate) => {
    c.article.sources.forEach((s) => seen.add(s.id));
    count[c.region]++;
    out.push(c);
  };
  // First the mix; then the diaspora's recent and significant stories; then whatever weighs most.
  for (const c of others) if (out.length < FRONT && count[c.region] < REGION_MIX[c.region] && fits(c)) add(c);
  significant.sort((x, y) => x.weight - y.weight);
  for (const c of significant) if (out.length < FRONT && count[c.region] < REGION_MIX[c.region] && fits(c)) add(c);
  for (const c of others) if (out.length < FRONT && c.region !== "punjab" && !out.includes(c) && fits(c)) add(c);
  for (const c of others) if (out.length < FRONT && !out.includes(c) && fits(c)) add(c);
  // A quiet few days: the week's issues make up the rest.
  for (const e of earlier) for (const article of e.articles) if (out.length < FRONT) {
    const c: Candidate = { edition: e, article, weight: 99, age: 99, position: 99, region: regionOf(article.kicker, articleText(article)) };
    if (fits(c)) add(c);
  }
  const [lead, ...rest] = out;
  rest.sort((x, y) => x.weight - y.weight);
  return [lead!, ...rest].map(({ edition, article }) => ({ edition, article }));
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
  // Two weeks of issues: the last three days lead, the week fills Latest and the sections, and features may be up to two weeks old.
  const earlier = useEarlierEditions(edition.date, 14);
  if (!edition.articles.length) return null;
  const plan = frontPlan(edition, earlier);
  const home = homePlan(plan);

  return (
    <View style={{ gap: SPACE.xl }}>
      <Featured stories={home.featured} art={art} wide={wide} narrow={narrow} />
      <Below home={home} wide={wide} narrow={narrow} />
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

type FrontImage = { kind: "photo"; file: string; alt: string; credit: string; source: string } | { kind: "concept"; file: string; alt: string } | { kind: "art"; art: PreviewArt } | null;
type FrontStory = { edition: Edition; article: EditionArticle };

/** A story's picture on the front page: its photograph, or for a feature a labelled illustration. Never a map. */
function imageOf(article: EditionArticle): FrontImage {
  const preview = previewOn() ? PREVIEW_ART[article.slug] : undefined;
  if (preview) return { kind: "art", art: preview };
  if (article.photo) return { kind: "photo", file: article.photo.file, alt: article.photo.alt, credit: `${article.photo.caption} ${article.photo.credit}`, source: article.photo.sourceUrl };
  if (article.art && mayIllustrate(article)) return { kind: "concept", file: article.art.file, alt: article.art.alt };
  return null;
}

/** The plain paper colour the minimal concept pieces are painted on, so they can sit whole in a wide frame. */
const CONCEPT_PAPER = "#F2EDE2";

function FrontPicture({ image, aspect, even = false }: { image: NonNullable<FrontImage>; aspect: number; even?: boolean }) {
  const { colors } = useTheme();
  const credit: TextStyle = { fontFamily: FONT.sans, fontSize: 10.5, lineHeight: 14, color: colors.inkFaint, minHeight: even ? 24 : undefined };
  const art = image.kind === "art" ? image.art : null;
  return (
    <View style={{ gap: 4, marginBottom: 2 }}>
      {/* Wide, shallow crops keep the upper part of a photograph, where a building's dome or roofline usually is; artwork is composed in the centre. */}
      <Image
        source={art ? art.source : editionFileUrl((image as { file: string }).file)}
        style={{ width: "100%", aspectRatio: aspect, backgroundColor: art?.style === "concept" ? CONCEPT_PAPER : colors.sunken }}
        contentFit={art?.style === "concept" ? "contain" : "cover"}
        contentPosition={art && art.style !== "photo" ? "center" : { top: "30%", left: "50%" }}
        transition={250}
        accessibilityLabel={art ? art.alt : (image as { alt: string }).alt}
      />
      <Text style={credit} numberOfLines={2}>
        {image.kind === "photo" ? image.credit : (art?.label ?? "Illustration: AI-generated for Sikhe. Not a photograph.")}
      </Text>
    </View>
  );
}

/** The meta line under a headline. */
function FrontByline({ article, date }: { article: EditionArticle; date: string }) {
  return (
    <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.6, textTransform: "uppercase" }}>
      {`${dayLabel(date)}  ·  By Sikhe  ·  ${article.readMinutes} min read`}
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

function Dek({ article, size, lines, words = 20 }: { article: EditionArticle; size: number; lines: number; words?: number }) {
  const { colors } = useTheme();
  return (
    <Text numberOfLines={lines} style={{ fontFamily: FONT.displayItalic, fontSize: size, lineHeight: Math.round(size * 1.45), color: colors.inkSoft }}>
      {clampWords(article.dek, words)}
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
      <Pressable accessibilityRole="link" style={{ gap: 6 }}>
        {(state) => children(!!(state as { hovered?: boolean }).hovered)}
      </Pressable>
    </Link>
  );
}

/** One story in the grid: picture, section, headline and date; the two leads add a short summary. */
function GridStory({ story, art, image, lead, narrow }: { story: FrontStory; art: Art; image: FrontImage; lead: boolean; narrow: boolean }) {
  const { colors } = useTheme();
  const { article } = story;
  // On a phone the secondary stories are a headline with a small picture beside it, so the page stays short.
  if (narrow && !lead) {
    return (
      <StoryLink story={story}>
        {(hovered) => (
          <View style={{ flexDirection: "row", gap: SPACE.md, alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: 5 }}>
              <Kicker article={article} art={art} />
              <Headline article={article} size={17} hovered={hovered} lines={4} />
              <GridDate story={story} />
            </View>
            {image && <Image source={image.kind === "art" ? image.art.source : editionFileUrl(image.file)} style={{ width: 96, aspectRatio: 1.6, backgroundColor: colors.sunken }} contentFit="cover" transition={250} accessibilityLabel={image.kind === "art" ? image.art.alt : image.alt} />}
          </View>
        )}
      </StoryLink>
    );
  }
  return (
    <View style={{ gap: 5, flex: 1 }}>
      <StoryLink story={story}>
        {(hovered) => (
          <>
            {image && <FrontPicture image={image} aspect={lead ? 2.6 : 2.4} even={!narrow} />}
            <Kicker article={article} art={art} />
            <Headline article={article} size={lead ? (narrow ? 23 : 25) : image ? 18.5 : 21} hovered={hovered} lines={image ? 3 : 4} />
            {lead && <Dek article={article} size={15} lines={2} words={30} />}
            {!lead && !image && <Dek article={article} size={14} lines={3} words={24} />}
          </>
        )}
      </StoryLink>
      {lead ? <FrontByline article={article} date={story.edition.date} /> : <GridDate story={story} />}
    </View>
  );
}

/**
 * PREVIEW: one of the two lead stories without a large photograph: set in
 * type, or with a small labelled illustration beside the text.
 */
function LeadStory({ story, art, illustration, narrow, size }: { story: FrontStory; art: Art; illustration: PreviewArt | null; narrow: boolean; size?: number }) {
  const { colors } = useTheme();
  const { article } = story;
  const credit: TextStyle = { fontFamily: FONT.sans, fontSize: 10, lineHeight: 13, color: colors.inkFaint };
  return (
    <View style={{ gap: 8, flex: 1 }}>
      <StoryLink story={story}>
        {(hovered) => (
          <View style={{ flexDirection: "row", gap: narrow ? SPACE.md : SPACE.lg, alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: 8 }}>
              <Kicker article={article} art={art} />
              <Headline article={article} size={size ?? (illustration ? (narrow ? 21 : 27) : narrow ? 26 : 32)} hovered={hovered} lines={narrow ? 6 : 4} />
              <Dek article={article} size={narrow ? 15 : 16} lines={illustration ? 3 : 4} words={illustration ? 30 : 40} />
            </View>
            {illustration && (
              <View style={{ width: narrow ? 104 : 176, gap: 4 }}>
                <Image source={illustration.source} style={{ width: "100%", aspectRatio: narrow ? 1 : 0.86, backgroundColor: colors.sunken }} contentFit="cover" contentPosition="center" transition={250} accessibilityLabel={illustration.alt} />
                <Text style={credit}>Illustration: AI-generated</Text>
              </View>
            )}
          </View>
        )}
      </StoryLink>
      <FrontByline article={article} date={story.edition.date} />
    </View>
  );
}

/** A secondary story's date: the day it was published. */
function GridDate({ story }: { story: FrontStory }) {
  return (
    <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.6, textTransform: "uppercase" }}>
      {dayLabel(story.edition.date)}
    </Text>
  );
}

/**
 * The news, as a plain grid: two leads side by side, then two rows of three.
 * Each row's pictures share one shape. A library photograph never appears
 * twice, and at most two labelled illustrations run.
 */
function FrontGrid({ front, art, wide, narrow }: { front: FrontStory[]; art: Art; wide: boolean; narrow: boolean }) {
  const { colors } = useTheme();
  const key = (f: FrontStory) => `${f.edition.date}/${f.article.slug}`;
  const pictures = new Map<FrontStory, FrontImage>();
  const shown = new Set<string>();
  let illustrations = 0;
  for (const f of front) {
    let image = imageOf(f.article);
    if (image?.kind === "photo") {
      if (shown.has(image.source)) image = null;
      else shown.add(image.source);
    }
    if (image?.kind === "concept") {
      if (illustrations >= 2) image = null;
      else illustrations++;
    }
    pictures.set(f, image);
  }
  const pictured = (f: FrontStory) => pictures.get(f) ?? null;
  // The two leads: the cover and the next story, pictured ones first after the cover.
  const [cover, ...others] = front;
  if (!cover) return null;
  // Pictured stories first; among them, North America and the diaspora ahead of Punjab.
  const regionRank = (f: FrontStory) => REGION_WEIGHT[regionOf(f.article.kicker, articleText(f.article))];
  const hasPicture = (f: FrontStory) => (previewOn() ? !!f.article.photo || (!!f.article.art && mayIllustrate(f.article)) : !!pictured(f));
  const byPicture = [...others].sort((a, b) => Number(!hasPicture(a)) - Number(!hasPicture(b)) || regionRank(a) - regionRank(b));
  const leads = [cover, byPicture[0]].filter((f): f is FrontStory => !!f);
  // PREVIEW: which lead treatment, and the small illustration each lead gets under it.
  const variant = previewLead();
  const leadArt = (f: FrontStory, n: number): PreviewArt | null => {
    const a = PREVIEW_ART[f.article.slug] ?? null;
    if (variant === "b") return a;
    if (variant === "c") return n === 1 ? a : null;
    return null;
  };
  const renderLead = (f: FrontStory, n: number, isNarrow: boolean) =>
    variant ? <LeadStory story={f} art={art} illustration={leadArt(f, n)} narrow={isNarrow} /> : <GridStory story={f} art={art} image={pictured(f)} lead narrow={isNarrow} />;
  const rest = byPicture.slice(1);
  const rows: FrontStory[][] = [leads, rest.slice(0, 3), rest.slice(3, 6)].filter((r) => r.length);
  const rule: ViewStyle = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg };

  if (narrow) {
    return (
      <View style={{ gap: SPACE.lg }}>
        {front.length > 0 &&
          [...leads, ...rest].map((f, n) => (
            <View key={key(f)} style={n > 0 ? rule : undefined}>
              {n < 2 ? renderLead(f, n, true) : <GridStory story={f} art={art} image={pictured(f)} lead={false} narrow />}
            </View>
          ))}
      </View>
    );
  }
  return (
    <View style={{ gap: SPACE.lg }}>
      {rows.map((row, r) => (
        <View key={r} style={r > 0 ? rule : undefined}>
          <Grid
            items={row}
            perRow={r === 0 ? 2 : wide ? 3 : 2}
            keyOf={key}
            render={(f) => (r === 0 ? renderLead(f, row.indexOf(f), false) : <GridStory story={f} art={art} image={pictured(f)} lead={false} narrow={false} />)}
          />
        </View>
      ))}
    </View>
  );
}


// ——— The Today page: six featured stories, then the news by place ———
// The top is a fixed grid of six, two rows of three, each story the same
// size, varied by its picture: a photograph, or a labelled piece of artwork.
// Underneath, the rest of the news sorted for browsing: Across the Diaspora,
// Latest, From Punjab and In Brief.

/** How many stories the featured grid shows. */
const FEATURED = 6;

const pieceRegion = (p: Piece): Region => regionOf(p.kicker, p.kind === "article" ? articleText(p.story.article) : `${p.place ?? ""} ${p.headline}`);

/** Splits the page plan into the featured six and the sections under them. */
function homePlan(plan: ReturnType<typeof frontPlan>) {
  const [cover, ...others] = plan.main;
  const regionRank = (f: FrontStory) => REGION_WEIGHT[regionOf(f.article.kicker, articleText(f.article))];
  const ordered = cover ? [cover, ...[...others].sort((a, b) => regionRank(a) - regionRank(b))] : [];
  const featured = ordered.slice(0, FEATURED);
  const spare = ordered.slice(FEATURED).map((f): Piece => ({ kind: "article", story: f, image: imageOf(f.article), date: f.edition.date, place: f.article.sources[0]?.place ?? null, kicker: f.article.kicker, headline: f.article.headline }));
  const atOf = (p: Piece) => (p.kind === "brief" ? p.at : `${p.date}T12:00:00Z`);
  let pool = [...spare, ...plan.sections.flatMap((s) => s.items), ...plan.latest];
  const takeFrom = (test: (p: Piece) => boolean, max: number, order?: (a: Piece, b: Piece) => number) => {
    const picked = pool.filter(test).sort(order ?? (() => 0)).slice(0, max);
    pool = pool.filter((p) => !picked.includes(p));
    return picked;
  };
  const articlesFirst = (a: Piece, b: Piece) => Number(a.kind !== "article") - Number(b.kind !== "article") || Number(!(a.kind === "article" && a.image)) - Number(!(b.kind === "article" && b.image)) || b.date.localeCompare(a.date);
  // North America first, then the wider diaspora.
  const diaspora = takeFrom((p) => pieceRegion(p) === "na" || pieceRegion(p) === "diaspora", 6, (a, b) => REGION_WEIGHT[pieceRegion(a)] - REGION_WEIGHT[pieceRegion(b)] || articlesFirst(a, b));
  // Punjab and the Panth, led by a story we wrote.
  const punjab = takeFrom((p) => pieceRegion(p) === "punjab" || pieceRegion(p) === "sikhi", 5, articlesFirst);
  // The newest of the rest, with their pictures; then the reports we only summarise, as text.
  const latest = takeFrom(() => true, 6, (a, b) => atOf(b).localeCompare(atOf(a)));
  const briefs = takeFrom((p) => p.kind === "brief", 6, (a, b) => atOf(b).localeCompare(atOf(a)));
  return { featured, diaspora, punjab, latest, briefs };
}

/** One of the six: picture, section, headline and date, each the same size. */
function FeaturedStory({ story, art }: { story: FrontStory; art: Art }) {
  const image = imageOf(story.article);
  return (
    <View style={{ gap: 5, flex: 1 }}>
      <StoryLink story={story}>
        {(hovered) => (
          <>
            {image ? <FrontPicture image={image} aspect={1.85} even /> : null}
            <Kicker article={story.article} art={art} />
            <Headline article={story.article} size={20} hovered={hovered} lines={3} />
          </>
        )}
      </StoryLink>
      <GridDate story={story} />
    </View>
  );
}

function Featured({ stories, art, wide, narrow }: { stories: FrontStory[]; art: Art; wide: boolean; narrow: boolean }) {
  const { colors } = useTheme();
  const rule: ViewStyle = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg };
  if (narrow) {
    return (
      <View style={{ gap: SPACE.lg }}>
        {stories.map((f, n) => (
          <View key={`${f.edition.date}/${f.article.slug}`} style={n > 0 ? rule : undefined}>
            <FeaturedStory story={f} art={art} />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={{ gap: SPACE.lg }}>
      <Grid items={stories} perRow={wide ? 3 : 2} keyOf={(f) => `${f.edition.date}/${f.article.slug}`} render={(f) => <FeaturedStory story={f} art={art} />} />
    </View>
  );
}

/** A small picture for the lists below, labelled when it is artwork. */
function SmallPicture({ image, width, aspect }: { image: NonNullable<FrontImage>; width: number; aspect: number }) {
  return <Thumb image={image} width={width} aspect={aspect} />;
}

/** Across the Diaspora: a story with its picture to the left. */
function DiasporaItem({ piece }: { piece: Piece }) {
  const image = piece.kind === "article" ? piece.image : null;
  return (
    <PieceLink piece={piece} style={{ flexDirection: "row", gap: SPACE.md, alignItems: "flex-start" }}>
      {(hovered) => (
        <>
          {image ? <SmallPicture image={image} width={104} aspect={1.45} /> : null}
          <View style={{ flex: 1, gap: 4 }}>
            <PieceKicker piece={piece} />
            <PieceHeadline piece={piece} size={16.5} hovered={hovered} lines={3} />
            <PieceMeta piece={piece} />
          </View>
        </>
      )}
    </PieceLink>
  );
}

/** Latest: the newest reports, with a small square picture where there is one. */
function FeedItem({ piece }: { piece: Piece }) {
  const image = piece.kind === "article" ? piece.image : null;
  return (
    <PieceLink piece={piece} style={{ flexDirection: "row", gap: SPACE.md, alignItems: "flex-start" }}>
      {(hovered) => (
        <>
          <View style={{ flex: 1, gap: 3 }}>
            <PieceHeadline piece={piece} size={15} hovered={hovered} lines={3} />
            <PieceMeta piece={piece} />
          </View>
          {image ? <SmallPicture image={image} width={56} aspect={1} /> : null}
        </>
      )}
    </PieceLink>
  );
}

/** In Brief: a headline and a line or two of what happened, no picture. */
function TextBrief({ piece }: { piece: Piece }) {
  return (
    <PieceLink piece={piece} style={{ gap: 4 }}>
      {(hovered) => (
        <>
          <PieceKicker piece={piece} />
          <PieceHeadline piece={piece} size={15.5} hovered={hovered} lines={3} />
          <PieceText piece={piece} lines={2} size={13} />
        </>
      )}
    </PieceLink>
  );
}

/** Pieces one under another, divided by hairlines. */
function Ruled({ items, render }: { items: Piece[]; render: (p: Piece) => ReactNode }) {
  const { colors } = useTheme();
  return (
    <View>
      {items.map((p, n) => (
        <View key={pieceKey(p)} style={n > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.sm + 2, marginTop: SPACE.sm + 2 } : undefined}>
          {render(p)}
        </View>
      ))}
    </View>
  );
}

/** From Punjab: a text-led lead story, then the rest as headlines beside it. */
function PunjabBlock({ items, narrow }: { items: Piece[]; narrow: boolean }) {
  const [lead, ...rest] = items;
  if (!lead) return null;
  const leadNode = (
    <PieceLink piece={lead} style={{ gap: 6 }}>
      {(hovered) => (
        <>
          <PieceKicker piece={lead} />
          <PieceHeadline piece={lead} size={23} hovered={hovered} lines={4} />
          <PieceText piece={lead} lines={3} size={14.5} />
          <PieceMeta piece={lead} />
        </>
      )}
    </PieceLink>
  );
  const list = (
    <Ruled
      items={rest}
      render={(p) => (
        <PieceLink piece={p} style={{ gap: 3 }}>
          {(hovered) => (
            <>
              <PieceKicker piece={p} />
              <PieceHeadline piece={p} size={15} hovered={hovered} lines={3} />
              <PieceMeta piece={p} />
            </>
          )}
        </PieceLink>
      )}
    />
  );
  if (narrow || !rest.length)
    return (
      <View style={{ gap: SPACE.md }}>
        {leadNode}
        {rest.length ? list : null}
      </View>
    );
  return <Columns gap={18}>{[<View key="lead">{leadNode}</View>, <View key="list">{list}</View>]}</Columns>;
}

function Block({ title, note, narrow, children }: { title: string; note?: string; narrow: boolean; children: ReactNode }) {
  return (
    <View style={{ gap: SPACE.sm }}>
      <SectionHead title={title} note={narrow ? undefined : note} />
      {children}
    </View>
  );
}

/** Everything under the featured six: two bands, each a wide block beside a narrow one. */
function Below({ home, wide, narrow }: { home: ReturnType<typeof homePlan>; wide: boolean; narrow: boolean }) {
  const { colors } = useTheme();
  const diaspora = home.diaspora.length ? (
    <Block title="Across the Diaspora" note="North America, Britain and beyond" narrow={narrow}>
      {narrow ? (
        <Ruled items={home.diaspora} render={(p) => <DiasporaItem piece={p} />} />
      ) : (
        <Grid items={home.diaspora} perRow={2} keyOf={pieceKey} render={(p) => <DiasporaItem piece={p} />} />
      )}
    </Block>
  ) : null;
  const latest = home.latest.length ? (
    <Block title="Latest" note="The newest reports" narrow={narrow}>
      <Ruled items={home.latest} render={(p) => <FeedItem piece={p} />} />
    </Block>
  ) : null;
  const punjab = home.punjab.length ? (
    <Block title="From Punjab" note="Developments that matter beyond Punjab" narrow={narrow}>
      <PunjabBlock items={home.punjab} narrow={narrow} />
    </Block>
  ) : null;
  const briefs = home.briefs.length ? (
    <Block title="In Brief" note="From other publishers" narrow={narrow}>
      <Ruled items={home.briefs} render={(p) => <TextBrief piece={p} />} />
    </Block>
  ) : null;
  if (narrow || !wide) {
    return (
      <View style={{ gap: SPACE.xl }}>
        {diaspora}
        {latest}
        {punjab}
        {briefs}
      </View>
    );
  }
  const band = (left: ReactNode, right: ReactNode) => (left && right ? <Columns gap={18} weights={[2, 1]}>{[<View key="l">{left}</View>, <View key="r">{right}</View>]}</Columns> : left ?? right);
  return (
    <View style={{ gap: SPACE.xl }}>
      {band(diaspora, latest)}
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg }}>{band(punjab, briefs)}</View>
    </View>
  );
}

// ——— PREVIEW: the curated front (?layout=1, 2 or 3) ———
// Four treatments that work together: a typography-led feature, a
// photography-led article, an illustrated article, and a compact brief with
// an optional thumbnail. The two leads sit over two rich stories and an
// In Brief column, then a row of three with small side thumbnails.

const toPiece = (f: FrontStory, image: FrontImage): Piece => ({ kind: "article", story: f, image, date: f.edition.date, place: f.article.sources[0]?.place ?? null, kicker: f.article.kicker, headline: f.article.headline });
const isPhoto = (i: FrontImage) => i?.kind === "photo";
const isArt = (i: FrontImage) => i?.kind === "art" || i?.kind === "concept";

/** Splits the front stories into leads, two rich stories, side-thumbnail stories, and those that run as briefs. */
function curate(front: FrontStory[]) {
  const pictures = new Map<FrontStory, FrontImage>();
  const shown = new Set<string>();
  for (const f of front) {
    let image = imageOf(f.article);
    if (image?.kind === "photo") {
      if (shown.has(image.source)) image = null;
      else shown.add(image.source);
    }
    pictures.set(f, image);
  }
  const pic = (f: FrontStory) => pictures.get(f) ?? null;
  const regionRank = (f: FrontStory) => REGION_WEIGHT[regionOf(f.article.kicker, articleText(f.article))];
  const real = (f: FrontStory) => !!f.article.photo || (!!f.article.art && mayIllustrate(f.article));
  const [cover, ...others] = front;
  if (!cover) return null;
  const ordered = [...others].sort((a, b) => Number(!real(a)) - Number(!real(b)) || regionRank(a) - regionRank(b));
  const leads = [cover, ordered[0]].filter((f): f is FrontStory => !!f);
  let rest = ordered.slice(1);
  const byRegion = (xs: FrontStory[]) => [...xs].sort((a, b) => regionRank(a) - regionRank(b));
  // The two rich stories: the best photograph and the best illustration, diaspora first.
  const photo = byRegion(rest.filter((f) => isPhoto(pic(f))))[0];
  const illustrated = byRegion(rest.filter((f) => pic(f)?.kind === "art" && (pic(f) as { art: PreviewArt }).art.style === "illustration"))[0] ?? byRegion(rest.filter((f) => isArt(pic(f))))[0];
  const rich = [photo, illustrated].filter((f): f is FrontStory => !!f);
  rest = rest.filter((f) => !rich.includes(f));
  const thumbs = rest.filter((f) => pic(f)).slice(0, 3);
  const briefs = rest.filter((f) => !thumbs.includes(f));
  return { leads, rich, thumbs, briefs, pic };
}

/** How many front stories run as briefs (so the In Brief column tops up from Latest). */
function briefFromFront(front: FrontStory[]) {
  return curate(front)?.briefs ?? [];
}

/** A small picture beside a compact story, labelled when it is an illustration. */
function Thumb({ image, width, aspect }: { image: NonNullable<FrontImage>; width: number; aspect: number }) {
  const { colors } = useTheme();
  const art = image.kind === "art" ? image.art : null;
  const concept = art?.style === "concept";
  return (
    <View style={{ width, gap: 3 }}>
      <Image
        source={art ? art.source : editionFileUrl((image as { file: string }).file)}
        style={{ width: "100%", aspectRatio: aspect, backgroundColor: concept ? CONCEPT_PAPER : colors.sunken }}
        contentFit={concept ? "contain" : "cover"}
        transition={250}
        accessibilityLabel={art ? art.alt : (image as { alt: string }).alt}
      />
      {image.kind !== "photo" && art?.style !== "photo" && <Text style={{ fontFamily: FONT.sans, fontSize: 9, color: colors.inkFaint }}>AI illustration</Text>}
    </View>
  );
}

/** Treatment 2: photography-led. The photograph on top, or beside the text when horizontal. */
function PhotoArticle({ story, art, image, horizontal = false }: { story: FrontStory; art: Art; image: NonNullable<FrontImage>; horizontal?: boolean }) {
  const { article } = story;
  if (horizontal) {
    return (
      <StoryLink story={story}>
        {(hovered) => (
          <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start" }}>
            <View style={{ width: "42%" }}>
              <FrontPicture image={image} aspect={2} />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Kicker article={article} art={art} />
              <Headline article={article} size={22} hovered={hovered} lines={4} />
              <Dek article={article} size={14} lines={3} words={26} />
              <GridDate story={story} />
            </View>
          </View>
        )}
      </StoryLink>
    );
  }
  return (
    <StoryLink story={story}>
      {(hovered) => (
        <>
          <FrontPicture image={image} aspect={2} />
          <Kicker article={article} art={art} />
          <Headline article={article} size={21} hovered={hovered} lines={3} />
          <Dek article={article} size={14} lines={2} words={22} />
          <GridDate story={story} />
        </>
      )}
    </StoryLink>
  );
}

/** Treatment 3: illustrated. The headline leads, the labelled illustration follows. */
function IllustratedArticle({ story, art, image, horizontal = false }: { story: FrontStory; art: Art; image: NonNullable<FrontImage>; horizontal?: boolean }) {
  const { article } = story;
  if (horizontal) {
    return (
      <StoryLink story={story}>
        {(hovered) => (
          <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Kicker article={article} art={art} />
              <Headline article={article} size={22} hovered={hovered} lines={4} />
              <Dek article={article} size={14} lines={3} words={26} />
              <GridDate story={story} />
            </View>
            <View style={{ width: "36%" }}>
              <FrontPicture image={image} aspect={1.6} />
            </View>
          </View>
        )}
      </StoryLink>
    );
  }
  return (
    <StoryLink story={story}>
      {(hovered) => (
        <>
          <Kicker article={article} art={art} />
          <Headline article={article} size={21} hovered={hovered} lines={3} />
          <FrontPicture image={image} aspect={2} />
          <Dek article={article} size={14} lines={2} words={22} />
          <GridDate story={story} />
        </>
      )}
    </StoryLink>
  );
}

/** Treatment 4: a compact brief, with an optional thumbnail to one side. */
function BriefItem({ piece, row = false, thumbLeft = false }: { piece: Piece; row?: boolean; thumbLeft?: boolean }) {
  const image = piece.kind === "article" ? piece.image : null;
  const thumb = image ? <Thumb image={image} width={row ? 112 : 64} aspect={row ? 1.3 : 1} /> : null;
  return (
    <PieceLink piece={piece} style={{ flexDirection: "row", gap: SPACE.md, alignItems: "flex-start" }}>
      {(hovered) => (
        <>
          {thumbLeft && thumb}
          <View style={{ flex: 1, gap: 4 }}>
            <PieceKicker piece={piece} />
            <PieceHeadline piece={piece} size={row ? 18 : 16} hovered={hovered} lines={row ? 4 : 3} />
            <PieceMeta piece={piece} />
          </View>
          {!thumbLeft && thumb}
        </>
      )}
    </PieceLink>
  );
}

/** The In Brief column: three smaller headlines under a small heading. */
function InBrief({ items }: { items: Piece[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: SPACE.sm }}>
      <View style={{ borderTopWidth: 2, borderTopColor: colors.rule, paddingTop: 6 }}>
        <Text variant="label" color="ink" style={{ fontSize: 10.5, letterSpacing: 1.1 }}>
          IN BRIEF
        </Text>
      </View>
      {items.map((p, n) => (
        <View key={pieceKey(p)} style={n > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.sm + 2 } : undefined}>
          <BriefItem piece={p} />
        </View>
      ))}
    </View>
  );
}

function CuratedFront({ front, latest, art, wide, narrow, layout }: { front: FrontStory[]; latest: Piece[]; art: Art; wide: boolean; narrow: boolean; layout: 1 | 2 | 3 }) {
  const { colors } = useTheme();
  const plan = curate(front);
  if (!plan) return null;
  const { leads, rich, thumbs, briefs, pic } = plan;
  const briefPieces = [...briefs.map((f) => toPiece(f, null)), ...latest].slice(0, 3);
  const rule: ViewStyle = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg };
  const richNode = (f: FrontStory, horizontal = false) => {
    const image = pic(f)!;
    return isPhoto(image) ? <PhotoArticle story={f} art={art} image={image} horizontal={horizontal} /> : <IllustratedArticle story={f} art={art} image={image} horizontal={horizontal} />;
  };
  const thumbRow = (thumbLeft: boolean) =>
    thumbs.map((f) => (
      <View key={`${f.edition.date}/${f.article.slug}`}>
        <BriefItem piece={toPiece(f, pic(f))} row thumbLeft={thumbLeft} />
      </View>
    ));

  if (narrow) {
    return (
      <View style={{ gap: SPACE.lg }}>
        {leads.map((f, n) => (
          <View key={n} style={n > 0 ? rule : undefined}>
            <LeadStory story={f} art={art} illustration={null} narrow />
          </View>
        ))}
        {rich.map((f) => (
          <View key={f.article.slug} style={rule}>
            {richNode(f)}
          </View>
        ))}
        <View style={rule}>
          <InBrief items={briefPieces} />
        </View>
        {thumbs.map((f) => (
          <View key={f.article.slug} style={rule}>
            <BriefItem piece={toPiece(f, pic(f))} row />
          </View>
        ))}
      </View>
    );
  }

  const thirds = wide ? [1, 1, 1] : [1, 1, 1];
  const leadRow =
    layout === 2 ? (
      <Columns gap={18} weights={[2, 1]}>
        {[<LeadStory key="a" story={leads[0]!} art={art} illustration={null} narrow={false} size={34} />, ...(leads[1] ? [<LeadStory key="b" story={leads[1]} art={art} illustration={null} narrow={false} size={24} />] : [])]}
      </Columns>
    ) : (
      <Columns gap={18} weights={[1, 1]}>
        {leads.map((f, n) => <LeadStory key={n} story={f} art={art} illustration={null} narrow={false} size={30} />)}
      </Columns>
    );
  const richRow =
    layout === 3 ? (
      <Columns gap={18} weights={[2, 1]}>
        {[
          <View key="rich" style={{ gap: SPACE.lg }}>
            {rich.map((f, n) => (
              <View key={f.article.slug} style={n > 0 ? rule : undefined}>
                {richNode(f, true)}
              </View>
            ))}
          </View>,
          <InBrief key="brief" items={briefPieces} />,
        ]}
      </Columns>
    ) : layout === 2 ? (
      <Columns gap={18} weights={thirds}>
        {[<InBrief key="brief" items={briefPieces} />, ...rich.map((f) => <View key={f.article.slug}>{richNode(f)}</View>)]}
      </Columns>
    ) : (
      <Columns gap={18} weights={thirds}>
        {[...rich.map((f) => <View key={f.article.slug}>{richNode(f)}</View>), <InBrief key="brief" items={briefPieces} />]}
      </Columns>
    );
  return (
    <View style={{ gap: SPACE.lg }}>
      {leadRow}
      <View style={rule}>{richRow}</View>
      {thumbs.length > 0 && (
        <View style={rule}>
          <Columns gap={18} weights={thirds}>
            {thumbRow(layout === 2)}
          </Columns>
        </View>
      )}
    </View>
  );
}

// ——— The rest of the front page: Latest, then the sections ———
// Everything below the main stories comes from the last week's issues: the
// stories they wrote (with their photographs) and their briefs. Each story
// appears once on the page, with the day it was published.

type Piece =
  | { kind: "article"; story: FrontStory; image: FrontImage; date: string; place: string | null; kicker: string; headline: string }
  | { kind: "brief"; brief: EditionBrief; date: string; at: string; place: string | null; kicker: string; headline: string };

// In the order they run: the diaspora first, Punjab's own news last.
const SECTIONS = [
  { title: "Global Sikh Affairs", note: "North America and the diaspora" },
  { title: "Community", note: "Seva, gurdwaras, achievements" },
  { title: "Politics", note: "Parties and governments" },
  { title: "Culture", note: "Heritage and the arts" },
  { title: "Punjab", note: "Punjab and the Panth" },
] as const;
type SectionTitle = (typeof SECTIONS)[number]["title"];
type Section = { title: SectionTitle; note: string; items: Piece[] };

/** How many stories the whole front page carries at most. */
const PAGE_MAX = 30;
/** How many each section carries at most. */
const SECTION_MAX = 4;

const ABROAD = /\b(canada|canadian|ontario|toronto|brampton|surrey|vancouver|calgary|edmonton|winnipeg|windsor|ottawa|montreal|quebec|united kingdom|uk|britain|british|england|london|birmingham|leicester|wolverhampton|slough|southall|hayes|scotland|wales|united states|u\.s\.|us|america|american|california|new york|new jersey|washington|texas|indiana|connecticut|yuba city|fresno|australia|melbourne|sydney|new zealand|auckland|pakistan|lahore|nankana|kartarpur|europe|italy|germany|france|belgium|netherlands|norway|malaysia|singapore|kenya|afghan|g20|trump|un)\b/i;
const PANTH = /akal takht|sgpc|panth|kartarpur|gurdwaras?$|takht/i;
const POLITICS = /\b(akali|shiromani akali dal|sad|bjp|aap|congress|bsp|election|elections|polls?|alliance|assembly|parliament|mla|mlas|senator|cabinet|chief minister|by-election|morcha)\b/i;

/** Which section a story belongs in, from its label, its headline and where it happened. */
function sectionOf(kicker: string, headline: string, place: string | null): SectionTitle {
  const k = kicker.trim().toLowerCase();
  if (/heritage|history|culture|arts?$|music|film|celebration|faith|gurbani|literature|language|books?/.test(k)) return "Culture";
  if (/community|seva|achievement|youth|education|sport|interfaith|health|gurdwara management/.test(k)) return "Community";
  if (PANTH.test(k)) return "Punjab";
  if (/politic|election/.test(k) || POLITICS.test(headline)) return "Politics";
  if (/khalistan|diaspora|canada|uk|united states|australia|immigration/.test(k) || ABROAD.test(`${place ?? ""} ${headline}`)) return "Global Sikh Affairs";
  return "Punjab";
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "Today", "Yesterday" or "Dec 18". */
function dayLabel(date: string) {
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (date === isoDay(today)) return "Today";
  if (date === isoDay(yesterday)) return "Yesterday";
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "2h ago" for a report from the last day, otherwise its day. */
function whenLabel(piece: Piece) {
  if (piece.kind === "brief") {
    const hours = (Date.now() - new Date(piece.at).getTime()) / 3_600_000;
    if (hours >= 0 && hours < 1) return "Just now";
    if (hours >= 1 && hours < 20) return `${Math.round(hours)}h ago`;
  }
  return dayLabel(piece.date);
}

const pieceKey = (p: Piece) => (p.kind === "article" ? `${p.story.edition.date}/${p.story.article.slug}` : p.brief.source.id);

/**
 * The page's plan: the main stories, then the newest reports for Latest, then
 * up to five stories for each section, pictured stories first. Never the same
 * report twice anywhere on the page.
 */
export function frontPlan(edition: Edition, earlier: Edition[]) {
  const main = frontStories(edition, earlier);
  const seen = new Set(main.flatMap((f) => f.article.sources.map((s) => s.id)));
  const headlines = main.map((f) => f.article.headline);
  // A story is new to the page if none of its reports is already on it, and no headline on it says the same thing.
  const fresh = (ids: string[], headline: string) => ids.length > 0 && !ids.some((id) => seen.has(id)) && !headlines.some((h) => sameStory(h, headline));
  const take = (ids: string[], headline: string) => {
    ids.forEach((id) => seen.add(id));
    headlines.push(headline);
  };
  const issues = [edition, ...earlier];

  const briefs: Piece[] = [];
  const briefIds = new Set<string>();
  const ageOf = (date: string) => daysBetween(edition.date, date);
  for (const e of issues.filter((i) => ageOf(i.date) <= 7))
    for (const b of e.briefs) {
      if (briefIds.has(b.source.id)) continue;
      briefIds.add(b.source.id);
      const at = b.source.publishedAt ?? `${e.date}T12:00:00Z`;
      const day = isoDay(new Date(at));
      briefs.push({ kind: "brief", brief: b, date: day > e.date ? e.date : day, at, place: b.source.place ?? null, kicker: b.kicker, headline: b.headline });
    }
  const atOf = (p: Piece) => (p.kind === "brief" ? p.at : `${p.date}T12:00:00Z`);
  briefs.sort((a, b) => atOf(b).localeCompare(atOf(a)));
  const idsOf = (p: Piece) => (p.kind === "article" ? p.story.article.sources.map((s) => s.id) : [p.brief.source.id]);

  // The sections first: the week's other written stories (pictured ones first), then the briefs, newest first.
  const mainSlugs = new Set(main.map((f) => `${f.edition.date}/${f.article.slug}`));
  const articles: Piece[] = issues
    .flatMap((e) =>
      e.articles.map((a): Piece => ({ kind: "article", story: { edition: e, article: a }, image: imageOf(a), date: e.date, place: a.sources[0]?.place ?? null, kicker: a.kicker, headline: a.headline })),
    )
    .filter((p) => !mainSlugs.has(pieceKey(p)))
    // News stays a week; a feature (good news in Community or Culture) may stay two.
    .filter((p) => p.kind === "article" && (ageOf(p.date) <= 7 || (p.story.article.tone === "good" && ["Community", "Culture"].includes(sectionOf(p.kicker, p.headline, p.place)))));
  const rank = (p: Piece) => (p.kind === "article" ? (p.image?.kind === "photo" ? 0 : p.image ? 1 : 2) : 3);
  // North America first among equals, then the wider diaspora.
  const weigh = (p: Piece) => REGION_WEIGHT[regionOf(p.kicker, `${p.place ?? ""} ${p.headline}`)];
  const pool = [...articles.sort((a, b) => rank(a) - rank(b) || b.date.localeCompare(a.date) || weigh(a) - weigh(b)), ...briefs.sort((a, b) => b.date.localeCompare(a.date) || weigh(a) - weigh(b))];

  const LATEST = 6;
  const sections: Section[] = SECTIONS.map((s) => ({ ...s, items: [] }));
  let count = main.length + LATEST;
  let illustrations = 0;
  const photos = new Set(main.map((f) => f.article.photo?.sourceUrl).filter((u): u is string => !!u));
  // Two rounds: every section gets three stories before any gets a fourth, so no section is crowded out.
  for (const cap of [2, 3, SECTION_MAX]) for (const p of pool) {
    if (count >= PAGE_MAX) break;
    if (!fresh(idsOf(p), p.headline)) continue;
    const section = sections.find((s) => s.title === sectionOf(p.kicker, p.headline, p.place))!;
    if (section.items.length >= cap) continue;
    // At most two labelled illustrations below the main stories, so they never repeat down the page.
    if (p.kind === "article" && p.image?.kind === "concept") {
      if (illustrations >= 2) p.image = null;
      else illustrations++;
    }
    if (p.kind === "article" && p.image?.kind === "photo") {
      if (photos.has(p.image.source)) p.image = null;
      else photos.add(p.image.source);
    }
    take(idsOf(p), p.headline);
    section.items.push(p);
    count++;
  }
  // Latest: the newest reports of the last few days that the sections didn't take.
  const since = isoDay(new Date(new Date(`${edition.date}T12:00:00`).getTime() - 3 * 86_400_000));
  const latest: Piece[] = [];
  for (const b of briefs) {
    if (latest.length >= LATEST) break;
    if (b.date < since || !fresh(idsOf(b), b.headline)) continue;
    take(idsOf(b), b.headline);
    latest.push(b);
  }
  // Still short: the newest reports come back from any section that can spare them (never a section's lead).
  while (latest.length < LATEST) {
    const spare = sections
      .filter((s) => s.items.length > 3)
      .flatMap((s) => s.items.slice(1).filter((p) => p.kind === "brief" && p.date >= since).map((p) => ({ s, p })))
      .sort((x, y) => atOf(y.p).localeCompare(atOf(x.p)))[0];
    if (!spare) break;
    spare.s.items.splice(spare.s.items.indexOf(spare.p), 1);
    latest.push(spare.p);
  }
  latest.sort((a, b) => atOf(b).localeCompare(atOf(a)));
  // Within a section, newest first, but led by its best-pictured story.
  for (const s of sections) {
    s.items.sort((a, b) => b.date.localeCompare(a.date));
    const photo = s.items.findIndex((p) => p.kind === "article" && p.image?.kind === "photo");
    const pictured = photo >= 0 ? photo : s.items.findIndex((p) => p.kind === "article" && p.image);
    const first = pictured >= 0 ? pictured : s.items.findIndex((p) => p.kind === "article");
    if (first > 0) s.items.unshift(...s.items.splice(first, 1));
  }
  return { main, latest, sections: sections.filter((s) => s.items.length >= 2) };
}

const STOP = new Set(["with", "from", "over", "after", "about", "into", "their", "they", "this", "that", "sikh", "sikhs", "says", "said", "amid", "ahead", "calls", "asks"]);
const wordsOf = (h: string) => new Set(h.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)));

/** Two headlines about the same thing: most of the shorter one's words are in the other. */
function sameStory(a: string, b: string) {
  const x = wordsOf(a);
  const y = wordsOf(b);
  if (!x.size || !y.size) return false;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.min(x.size, y.size) >= 0.6;
}

/** The small line under a story: its day, and who wrote it or where it was reported. */
function PieceMeta({ piece }: { piece: Piece }) {
  const text = piece.kind === "article" ? `${whenLabel(piece)}  ·  By Sikhe  ·  ${piece.story.article.readMinutes} min read` : `${whenLabel(piece)}  ·  ${outletName(piece.brief.source.outlet)} ›`;
  return (
    <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.6, textTransform: "uppercase" }}>
      {text}
    </Text>
  );
}

function PieceKicker({ piece }: { piece: Piece }) {
  const good = piece.kind === "article" ? piece.story.article.tone === "good" : true;
  const place = piece.place && !BROAD.test(piece.place.trim()) ? piece.place.toUpperCase() : null;
  return (
    <Text variant="label" color={good ? "accentInk" : "danger"} style={{ fontSize: 10, letterSpacing: 0.9 }}>
      {piece.kicker}
      {place ? <Text variant="label" color="inkFaint" style={{ fontSize: 10, letterSpacing: 0.9 }}>{`  ·  ${place}`}</Text> : null}
    </Text>
  );
}

/** A story's link: its own page for a story we wrote, the publisher's report for a brief. */
function PieceLink({ piece, children, style }: { piece: Piece; children: (hovered: boolean) => ReactNode; style?: ViewStyle }) {
  if (piece.kind === "article") {
    return (
      <Link href={articleHref(piece.story.edition.date, piece.story.article.slug)} asChild>
        <Pressable accessibilityRole="link" style={StyleSheet.flatten([{ gap: 7 }, style])}>
          {(state) => children(!!(state as { hovered?: boolean }).hovered)}
        </Pressable>
      </Link>
    );
  }
  return (
    <Pressable accessibilityRole="link" onPress={() => openStory(piece.brief.source)} style={StyleSheet.flatten([{ gap: 7 }, style])}>
      {(state) => children(!!(state as { hovered?: boolean }).hovered)}
    </Pressable>
  );
}

function PieceHeadline({ piece, size, hovered, lines = 4 }: { piece: Piece; size: number; hovered: boolean; lines?: number }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="header" numberOfLines={lines} style={[{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.24), letterSpacing: -0.12, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }, BALANCE]}>
      {piece.headline}
    </Text>
  );
}

function PieceText({ piece, lines, size = 13.5 }: { piece: Piece; lines: number; size?: number }) {
  const { colors } = useTheme();
  const text = clampWords(piece.kind === "article" ? piece.story.article.dek : piece.brief.text, 20);
  const italic = piece.kind === "article";
  return (
    <Text numberOfLines={lines} style={{ fontFamily: italic ? FONT.displayItalic : FONT.serif, fontSize: size, lineHeight: Math.round(size * 1.46), color: colors.inkSoft }}>
      {text}
    </Text>
  );
}

/** Layout: a compact story, with a small picture to the right when it has one. */
function CompactStory({ piece }: { piece: Piece }) {
  const { colors } = useTheme();
  const image = piece.kind === "article" ? piece.image : null;
  return (
    <PieceLink piece={piece} style={{ flexDirection: "row", gap: SPACE.md, alignItems: "flex-start" }}>
      {(hovered) => (
        <>
          <View style={{ flex: 1, gap: 4 }}>
            <PieceKicker piece={piece} />
            <PieceHeadline piece={piece} size={15} hovered={hovered} lines={3} />
            <PieceMeta piece={piece} />
          </View>
          {image && <Image source={image.kind === "art" ? image.art.source : editionFileUrl(image.file)} style={{ width: 84, aspectRatio: 1.75, backgroundColor: colors.sunken }} contentFit="cover" transition={250} accessibilityLabel={image.kind === "art" ? image.art.alt : image.alt} />}
        </>
      )}
    </PieceLink>
  );
}

/** Compact stories one under another, divided by hairlines. */
function CompactList({ items }: { items: Piece[] }) {
  const { colors } = useTheme();
  return (
    <View>
      {items.map((p, n) => (
        <View key={pieceKey(p)} style={n > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.sm + 2, marginTop: SPACE.sm + 2 } : undefined}>
          <CompactStory piece={p} />
        </View>
      ))}
    </View>
  );
}

/**
 * More news: Latest and the sections as compact columns, three across on a
 * wide screen, two on a tablet, one on a phone. Each is a list of headlines
 * with a small picture where there is one.
 */
function MoreNews({ latest, sections, wide, narrow }: { latest: Piece[]; sections: Section[]; wide: boolean; narrow: boolean }) {
  const blocks = [...(latest.length ? [{ title: "Latest", note: "The newest reports", items: latest }] : []), ...sections];
  if (!blocks.length) return null;
  return (
    <Grid
      items={blocks}
      perRow={narrow ? 1 : wide ? 3 : 2}
      keyOf={(b) => b.title}
      render={(b) => (
        <View style={{ gap: SPACE.sm }}>
          <SectionHead title={b.title} note={narrow ? undefined : b.note} />
          <CompactList items={b.items} />
        </View>
      )}
    />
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
