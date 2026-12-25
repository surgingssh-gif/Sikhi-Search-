import { Image } from "expo-image";
import { Link, router, useLocalSearchParams, type Href } from "expo-router";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type TextStyle, type ViewStyle } from "react-native";
import { editionFileUrl, useEarlierEditions, useEditions, useNews, type Edition, type EditionArt, type EditionArticle, type EditionBrief, type EditionParagraph, type EditionSource } from "@/lib/api";
import { showsArt, GOVERNMENT_LINE, readerInterest } from "@ask-sikhi/core/rules";
import { external } from "@/lib/external";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE, WIDE } from "@/theme/tokens";
import { outletName } from "./StoryCard";
import { storyKey, type PageRef } from "@/lib/pages";
import { PageBar, PageDiscussion, TextAction } from "./Discussions";
import { DIASPORA_REGIONS, fileStory, type Filing, PUNJAB_TOPICS } from "@/lib/desks";
import { PhoneTabs } from "./Phone";
import { Text } from "./Text";
import { FollowStory } from "./Topics";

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

type PictureOf = { art: EditionArt; kind: "photo" | "illustration" | "map"; credit?: string; href?: string };
/**
 * The article's picture: the art desk's labelled artwork where it has some to
 * show; a licensed or archival photograph of the place it names; or its map.
 */
const pictureOf = (article: EditionArticle): PictureOf | null =>
  showsArt(article)
    ? { art: article.art!, kind: "illustration", credit: article.art!.label, href: article.art!.sourceUrl }
    : article.photo
      ? { art: article.photo, kind: "photo", credit: article.photo.credit, href: article.photo.sourceUrl }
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



/** Newspaper column text: justified and hyphenated on the web for the article page; ragged right on the front, which reads more easily in narrow columns. */
/** Headlines wrap in even lines on the web, rather than leaving one word alone on the last. */
const BALANCE = (Platform.OS === "web" ? { textWrap: "balance" } : {}) as TextStyle;

function useColumnType(size: number, justify = true): TextStyle {
  const { colors } = useTheme();
  const web = Platform.OS === "web" ? ({ textAlign: justify ? "justify" : "left", hyphens: "auto", WebkitHyphens: "auto" } as TextStyle) : null;
  return { fontFamily: FONT.serif, fontSize: size, lineHeight: Math.round(size * 1.6), color: colors.ink, ...web };
}

/**
 * A photograph, illustration or map. The article page prints its caption and
 * full credit, linked to the photograph's own page; the news pages show it bare,
 * one click from that credit. Leaves itself out if the file won't load.
 */
function Picture({ picture, bare = false, aspect }: { picture: PictureOf | null; bare?: boolean; aspect?: number }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!picture || failed) return null;
  const { art, kind } = picture;
  return (
    <View style={{ gap: 5 }}>
      <View style={{ width: "100%", aspectRatio: aspect ?? (kind === "map" ? 1200 / 750 : 3 / 2), backgroundColor: colors.sunken, overflow: "hidden" }}>
        <Image source={editionFileUrl(art.file)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={250} accessibilityLabel={art.alt} onError={() => setFailed(true)} />
      </View>
      {!bare && kind !== "map" && (
        <Text style={{ fontFamily: FONT.sans, fontSize: 11, lineHeight: 15, color: colors.inkFaint }}>
          {art.caption}{" "}
          {picture.href ? <Text {...external(picture.href)} style={{ fontFamily: FONT.sans, fontSize: 11, lineHeight: 15, color: colors.inkFaint, textDecorationLine: "underline" }}>{picture.credit}</Text> : picture.credit}
        </Text>
      )}
      {!bare && kind === "map" && (
        <Text variant="meta" color="inkFaint" style={{ fontSize: 9, letterSpacing: 0.4, textTransform: "uppercase", textAlign: "right" }}>
          Map: Sikhe · Natural Earth
        </Text>
      )}
    </View>
  );
}

/** The section and, where there is one, the place: "JUSTICE · MOHALI". */
function Kicker({ article, art, center }: { article: EditionArticle; art: Art; center?: boolean }) {
  const place = article.place !== undefined ? article.place?.toUpperCase() : (article.map?.caption?.toUpperCase() ?? datelineOf(article, art));
  return (
    <Text variant="label" color={article.tone === "good" ? "accentInk" : "danger"} style={[{ fontSize: 10, letterSpacing: 0.9 }, center && { textAlign: "center" }]}>
      {article.kicker}
      {place ? <Text variant="label" color="inkFaint" style={{ fontSize: 10, letterSpacing: 0.9 }}>{`  ·  ${place}`}</Text> : null}
    </Text>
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


/** A section's heading on the front page: a heavy rule, the name, and a line saying what's in it. */
export function SectionHead({ title, note, link }: { title: string; note?: string; link?: { label: string; href: Href } }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stripHead, { borderTopColor: colors.rule, borderBottomColor: colors.line }]}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 16, color: colors.ink }}>{title}</Text>
      {link ? <MoreLink {...link} /> : note ? (
        <Text variant="meta" color="inkFaint" style={{ fontSize: 10.5, flexShrink: 1, textAlign: "right" }} numberOfLines={1}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** A quiet link to a page or to one category of it. */
function MoreLink({ label, href }: { label: string; href: Href }) {
  const { colors } = useTheme();
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" hitSlop={6}>
        {(state) => <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, letterSpacing: 0.3, color: colors.accentInk, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }}>{label}</Text>}
      </Pressable>
    </Link>
  );
}

/** How many stories the front page shows. */
const FRONT = 8;

/** A summary cut to about `max` words, ending at a sentence where one ends close enough. */
export function clampWords(text: string, max: number) {
  const words = text.trim().split(/\s+/);
  if (words.length <= max) return text.trim();
  const cut = words.slice(0, max).join(" ");
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  if (stop > cut.length * 0.6) return cut.slice(0, stop + 1);
  return `${cut.replace(/[,;:—-]+$/, "")}…`;
}

// Where a story happens, for the page's mix: most readers are in the United States and Canada.
type Region = "na" | "diaspora" | "punjab" | "sikhi";
const SIKHI = /akal takht|sgpc|jathedar|takht|gurpurab|shaheedi|panth|gurbani|guru /i;

const filingOf = (a: EditionArticle): Filing => ({
  kicker: a.kicker,
  headline: a.headline,
  text: `${a.dek} ${a.paragraphs[0]?.text ?? ""}`,
  places: a.place ? [a.place] : a.sources.filter((s) => !s.background).map((s) => s.place ?? ""),
});

function regionOf(story: Filing): Region {
  const filed = fileStory(story);
  if (filed?.page === "diaspora") return filed.filter === "us" || filed.filter === "canada" ? "na" : "diaspora";
  if (/heritage|history|culture|faith|gurbani|arts?$|music|literature|celebration/i.test(story.kicker) || SIKHI.test(story.headline)) return "sikhi";
  return "punjab";
}

const REGION_WEIGHT: Record<Region, number> = { na: -1.5, diaspora: -0.75, sikhi: 0, punjab: 1 };
/** How much Sikhs abroad would want to read a story, 0-3. */
const interestOf = (a: EditionArticle) => readerInterest({ interest: a.interest, headline: a.headline, kicker: a.kicker, region: regionOf(filingOf(a)) });
/** How a story weighs for the front, lightest first: what its readers want counts most, then its age, its place in its own issue and whether it has a picture. */
const weightOf = (a: EditionArticle, age: number, position: number) => (3 - interestOf(a)) * 2.5 + age * 1.5 + position * 0.5 + (imageOf(a) ? 0 : 3);
/** The page's mix of the eight main stories, about 45/25/20/10. A guide: the rest fill by weight. */
const REGION_MIX: Record<Region, number> = { na: 4, diaspora: 2, punjab: 1, sikhi: 1 };

/** Days from `b` to `a`, both YYYY-MM-DD. */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000);

/**
 * The front page's main stories. The lead is the story of today's or
 * yesterday's paper that Sikhs abroad would most want to read. The others come
 * from the last three days' issues, weighed the same way, so most are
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
      const region = regionOf(filingOf(article));
      candidates.push({ edition: e, article, region, age, position, weight: weightOf(article, age, position) });
    });
  }
  const cover = candidates.filter((c) => c.age <= 1).sort((x, y) => x.weight - y.weight)[0] ?? candidates[0];
  const all = candidates.filter((c) => c !== cover);
  // Recent: the last three days. Up to five days old, only a diaspora story its issue led with or close to it.
  const others = all.filter((c) => c.age <= 2 && interestOf(c.article) >= 1);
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
    const c: Candidate = { edition: e, article, weight: 99, age: 99, position: 99, region: regionOf(filingOf(article)) };
    if (fits(c)) add(c);
  }
  const [lead, ...rest] = out;
  rest.sort((x, y) => x.weight - y.weight);
  return [lead!, ...rest].map(({ edition, article }) => ({ edition, article }));
}

/**
 * The front page of one day's paper: two lead stories side by side, three
 * smaller ones under each, then the rest of the news by place.
 */
export function Magazine({ edition }: { edition: Edition }) {
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const narrow = width < NARROW;
  const art = useSourceArt();
  // Two weeks of issues: the last three days lead, the rest fill the sections, and features may be up to two weeks old.
  const earlier = useEarlierEditions(edition.date, 14);
  if (!edition.articles.length) return null;
  const plan = frontPlan(edition, earlier);
  const featured = featuredStories(plan);

  return (
    <View style={{ gap: SPACE.xl }}>
      <FrontGrid stories={featured} art={art} wide={wide} narrow={narrow} />
      <Below news={belowPlan(featured, [edition, ...earlier])} wide={wide} narrow={narrow} />
      <PaperNote />
    </View>
  );
}

/** How much Sikhs abroad would want to read a story or a brief, less a little for each day of its age. */
const pullOf = (p: Piece, newest: string) =>
  (p.kind === "article" ? interestOf(p.story.article) : readerInterest({ headline: p.headline, kicker: p.kicker, region: pieceRegion(p) })) - daysBetween(newest, p.date) * 0.2;

/** How the paper is made, and what its pictures are: said once, since the pictures on the news pages carry no captions. */
export function PaperNote() {
  return (
    <Text variant="meta" color="inkFaint" style={{ textAlign: "center", fontSize: 10 }}>
      Every story in this paper is written by AI from the publishers&apos; own reporting, which each one lists and links. Photographs are library and archival photographs of places, from Wikimedia Commons, never of the events themselves. Illustrations are made with AI. Open a story for its picture&apos;s full credit or label.
    </Text>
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
          <Picture picture={pictureOf(article)} bare aspect={16 / 10} />
        </Pressable>
      </Link>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Kicker article={article} art={art} />
        <Link href={articleHref(edition.date, article.slug)} asChild>
          <Pressable accessibilityRole="link">
            {(state) => (
              <Text level={3} style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.22), letterSpacing: -0.12, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={2}>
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

type FrontImage = { kind: "photo"; file: string; alt: string; source: string } | { kind: "art"; file: string; alt: string; medium: string } | null;
type FrontStory = { edition: Edition; article: EditionArticle };

/** A story's picture on the front page: its photograph (or archival photograph), or the art desk's labelled artwork. Never a map. */
export function imageOf(article: EditionArticle): FrontImage {
  if (showsArt(article)) return { kind: "art", file: article.art!.file, alt: `AI illustration: ${article.art!.alt}`, medium: article.art!.medium! };
  if (article.photo) return { kind: "photo", file: article.photo.file, alt: article.photo.alt, source: article.photo.sourceUrl };
  return null;
}

/** A story's picture on the news pages. Its caption, credit or AI label is on the article page it opens. */
export function FrontPicture({ image, aspect, artTop }: { image: NonNullable<FrontImage>; aspect: number; artTop?: `${number}%` }) {
  const { colors } = useTheme();
  const concept = image.kind === "art" && image.medium === "concept";
  return (
    <View style={{ marginBottom: 3 }}>
      {/* Wide, shallow crops keep the upper part of a photograph, where a building's dome or roofline usually is; artwork keeps a little more of its top. Conceptual pieces set their objects low in the picture, so they keep more of the bottom. The very shallow leads keep a photograph's roofline, and the middle of a piece of artwork. */}
      <Image
        source={editionFileUrl(image.file)}
        style={{ width: "100%", aspectRatio: aspect, backgroundColor: colors.sunken }}
        contentFit="cover"
        contentPosition={{ top: concept ? "60%" : image.kind === "art" ? (artTop ?? (aspect > 2.7 ? "50%" : "18%")) : aspect > 1.9 ? "3%" : "30%", left: "50%" }}
        transition={250}
        accessibilityLabel={image.alt}
      />
    </View>
  );
}


function Headline({ article, size, hovered, lines = 4, level = 3 }: { article: EditionArticle; size: number; hovered: boolean; lines?: number; level?: 2 | 3 }) {
  const { colors } = useTheme();
  const big = size >= 30;
  return (
    <Text level={level} numberOfLines={lines} style={[{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * (big ? 1.1 : 1.22)), letterSpacing: big ? -0.022 * size : -0.12, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }, BALANCE]}>
      {article.headline}
    </Text>
  );
}



/** A story's link wrapper, passing the hover state down. */
function StoryLink({ story, children, fill = false }: { story: FrontStory; children: (hovered: boolean) => ReactNode; fill?: boolean }) {
  return (
    <Link href={articleHref(story.edition.date, story.article.slug)} asChild>
      <Pressable accessibilityRole="link" style={fill ? { gap: 6, flexGrow: 1 } : { gap: 6 }}>
        {(state) => children(!!(state as { hovered?: boolean }).hovered)}
      </Pressable>
    </Link>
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



// ——— The Today page: two leads, three stories under each, then the news by place ———
// Each story has a photograph or a labelled piece of artwork: above the words
// for the leads, beside them for the rest. Underneath, the rest of the news sorted for browsing: Across the
// Diaspora, Latest, From Punjab and In Brief.

/** How many the front page features: two leads and three under each. */
const FRONT_FEATURED = 8;
/** The front page mixes photographs with artwork: this many of its featured stories are artwork, or fewer when the news has fewer. */
const FEATURED_ART = 3;

const pieceFiling = (p: Piece): Filing => (p.kind === "article" ? filingOf(p.story.article) : { kicker: p.kicker, headline: p.headline, text: p.brief.text, places: [p.place ?? ""] });
const pieceRegion = (p: Piece): Region => regionOf(pieceFiling(p));

/** Picks the featured stories from the page plan, leads first. */
function featuredStories(plan: ReturnType<typeof frontPlan>) {
  const [cover, ...others] = plan.main;
  const ordered = cover ? [cover, ...others] : [];
  const weight = (f: FrontStory) => weightOf(f.article, cover ? daysBetween(cover.edition.date, f.edition.date) : 0, 0);
  // Every featured story has a different picture: the lead keeps its place, then the stories whose picture isn't already in
  // the grid, first from the day's main stories and then from the sections; one without a picture only fills a gap.
  const pictureKey = (image: FrontImage) => (image ? (image.kind === "photo" ? image.source ?? image.file : image.file) : null);
  const used = new Set<string>();
  const featured: FrontStory[] = [];
  const feature = (f: FrontStory) => {
    const key = pictureKey(imageOf(f.article));
    if (key) used.add(key);
    featured.push(f);
  };
  if (cover) feature(cover);
  const inSections = plan.sections.flatMap((s) => s.items).flatMap((p) => (p.kind === "article" ? [p.story] : []));
  const candidates = [...ordered.slice(1), ...inSections.sort((a, b) => weight(a) - weight(b))];
  const isArt = (f: FrontStory) => imageOf(f.article)?.kind === "art";
  const shown = (kind: "art" | "photo") => featured.filter((f) => imageOf(f.article)?.kind === kind).length;
  // Room is kept for up to FEATURED_ART pieces of artwork; a second pass drops the limits rather than leave a gap.
  const photoMax = FRONT_FEATURED - Math.min(FEATURED_ART, [...new Set([cover, ...candidates])].filter((f) => f && isArt(f)).length);
  for (const mixed of [true, false])
    for (const f of candidates) {
      const key = pictureKey(imageOf(f.article));
      if (featured.length >= FRONT_FEATURED || !key || used.has(key) || featured.some((o) => sameStory(o.article.headline, f.article.headline))) continue;
      if (mixed && (isArt(f) ? shown("art") >= FEATURED_ART : shown("photo") >= photoMax)) continue;
      feature(f);
    }
  for (const f of ordered) if (featured.length < FRONT_FEATURED && !featured.includes(f)) feature(f);
  return featured;
}

/** One of the two leads: picture, section, a bigger headline, a short summary and the date. */
function LeadStory({ story, art, narrow }: { story: FrontStory; art: Art; narrow: boolean }) {
  const { colors } = useTheme();
  const { article } = story;
  const image = imageOf(article);
  return (
    <View style={{ gap: 5 }}>
      <StoryLink story={story}>
        {(hovered) => (
          <>
            {image ? <FrontPicture image={image} aspect={narrow ? 1.88 : 2.9} /> : null}
            <Kicker article={article} art={art} />
            <Headline level={2} article={article} size={narrow ? 26 : 21} hovered={hovered} lines={narrow ? 5 : 3} />
            <Text numberOfLines={narrow ? 5 : 2} style={{ fontFamily: FONT.displayItalic, fontSize: narrow ? 15 : 14.5, lineHeight: narrow ? 22 : 20, color: colors.inkSoft }}>
              {clampWords(article.dek, narrow ? 30 : 24)}
            </Text>
          </>
        )}
      </StoryLink>
      <GridDate story={story} />
    </View>
  );
}

/** A story under the leads: its picture on the left, and beside it the headline and, on a wide screen, a line or two of summary. */
function SideStory({ story, art, wide }: { story: FrontStory; art: Art; wide: boolean }) {
  const { colors } = useTheme();
  const { article } = story;
  const image = imageOf(article);
  return (
    <StoryLink story={story} fill>
      {(hovered) => (
        <View style={[boxed(colors, hovered), { flexDirection: "row", gap: wide ? SPACE.lg : SPACE.md, alignItems: "flex-start" }]}>
          {image && wide ? (
            <View style={{ width: "31%" }}>
              <FrontPicture image={image} aspect={1.3} />
            </View>
          ) : image ? (
            <SmallPicture image={image} width={124} aspect={1.3} />
          ) : null}
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <Kicker article={article} art={art} />
            <Headline level={2} article={article} size={wide ? 17 : 16.5} hovered={hovered} lines={wide ? 3 : 4} />
            {wide ? (
              <Text numberOfLines={2} style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 19.5, color: colors.inkSoft }}>
                {clampWords(article.dek, 18)}
              </Text>
            ) : null}
            <GridDate story={story} />
          </View>
        </View>
      )}
    </StoryLink>
  );
}

/** The thin square box around each of the smaller stories; its edge darkens under the pointer. */
const boxed = (colors: { line: string; inkFaint: string }, hovered: boolean): ViewStyle => ({
  flexGrow: 1,
  borderWidth: 1,
  borderColor: hovered ? colors.inkFaint : colors.line,
  padding: SPACE.md + 2,
});

/**
 * The front page's news: two leads side by side with a rule between them, then
 * the smaller stories in matching boxes, two to a row. Both boxes in a row are
 * the same height, and the whole box opens the story.
 */
function FrontGrid({ stories, art, wide, narrow }: { stories: FrontStory[]; art: Art; wide: boolean; narrow: boolean }) {
  const keyOf = (f: FrontStory) => `${f.edition.date}/${f.article.slug}`;
  const leads = stories.slice(0, 2);
  const others = stories.slice(2);
  if (narrow) {
    return (
      <View style={{ gap: SPACE.lg }}>
        {stories[0] ? <LeadStory story={stories[0]} art={art} narrow /> : null}
        <PhoneRows items={stories.slice(1).map(pieceOf)} first />
      </View>
    );
  }
  const rows = Array.from({ length: Math.ceil(others.length / 2) }, (_, r) => others.slice(r * 2, r * 2 + 2));
  return (
    <View style={{ gap: SPACE.lg }}>
      <Columns gap={18}>{leads.map((f) => <LeadStory key={keyOf(f)} story={f} art={art} narrow={false} />)}</Columns>
      <View style={{ gap: SPACE.md }}>
        {rows.map((row) => (
          <View key={keyOf(row[0]!)} style={{ flexDirection: "row", gap: SPACE.md }}>
            {row.map((f) => (
              <View key={keyOf(f)} style={{ flex: 1, minWidth: 0 }}>
                <SideStory story={f} art={art} wide={wide} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

/** A front-page story as one of the page's pieces. */
const pieceOf = (story: FrontStory): Piece => ({ kind: "article", story, image: imageOf(story.article), date: story.edition.date, place: story.article.place ?? null, kicker: story.article.kicker, headline: story.article.headline });

/** What makes two pictures the same one. */
const pictureId = (image: FrontImage) => (image ? (image.kind === "photo" ? image.source : image.file) : null);

/**
 * Stories on a phone: a headline with a small picture beside it, one under
 * another and divided by hairlines. A picture already shown isn't repeated.
 * `first`: a line above the first one too.
 */
function PhoneRows({ items, first = false, shown = [] }: { items: Piece[]; first?: boolean; shown?: (string | null)[] }) {
  const { colors } = useTheme();
  const used = new Set(shown);
  return (
    <View>
      {items.map((p, n) => {
        const own = p.kind === "article" ? p.image : null;
        const image = own && !used.has(pictureId(own)) ? own : null;
        if (image) used.add(pictureId(image));
        return (
          <View key={pieceKey(p)} style={{ borderTopWidth: n || first ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.line, paddingTop: n || first ? SPACE.lg : 0, paddingBottom: n < items.length - 1 ? SPACE.lg : 0 }}>
            <PieceLink piece={p}>
              {(hovered) => (
                <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start" }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                    <PieceKicker piece={p} />
                    <PieceHeadline piece={p} size={17} hovered={hovered} lines={4} />
                    <PieceMeta piece={p} />
                  </View>
                  {image ? <SmallPicture image={image} width={104} aspect={1.33} /> : null}
                </View>
              )}
            </PieceLink>
          </View>
        );
      })}
    </View>
  );
}

/** A section on a phone's front page: its places or subjects as tabs, and the chosen one's stories beneath. */
function PhoneSection({ title, all, groups }: { title: string; all: Href; groups: { label: string; items: Piece[]; more: { label: string; href: Href } }[] }) {
  const [at, setAt] = useState<string | null>(null);
  const group = groups.find((g) => g.label === at) ?? groups[0];
  if (!group) return null;
  return (
    <View style={{ gap: SPACE.lg }}>
      <View>
        <SectionHead title={title} link={{ label: "See all ›", href: all }} />
        <PhoneTabs items={groups.map((g) => ({ key: g.label, label: g.label }))} chosen={group.label} onChoose={setAt} />
      </View>
      <PhoneRows key={group.label} items={group.items} />
      <MoreLink {...group.more} />
    </View>
  );
}

/** A small picture for the lists below. */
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
          {image ? <SmallPicture image={image} width={112} aspect={1.3} /> : null}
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

/**
 * What runs under the featured stories, none of it repeated from them: up to
 * three stories for each part of the diaspora, the same for Punjab under three
 * plain headings, and a few more of the paper's own articles.
 */
export function belowPlan(featured: FrontStory[], issues: Edition[]) {
  const newest = issues[0]!.date;
  const all = distinctPieces(issues, () => true, featured);
  const taken = new Set<string>();
  const filed = all.map((piece) => ({ piece, filed: fileStory(pieceFiling(piece)) }));
  // This week's stories written by Sikhe first, the ones readers would most want on top.
  const own = (p: Piece) => p.kind === "article" && daysBetween(newest, p.date) <= 7;
  const first = (p: Piece) => own(p) && pullOf(p, p.date) >= 1;
  const take = (test: (f: ReturnType<typeof fileStory>) => boolean, max: number) => {
    const picked = filed
      .filter((x) => !taken.has(pieceKey(x.piece)) && test(x.filed))
      .map((x) => x.piece)
      .sort((a, b) => Number(first(b)) - Number(first(a)) || pullOf(b, newest) - pullOf(a, newest) || b.date.localeCompare(a.date))
      .slice(0, max);
    picked.forEach((p) => taken.add(pieceKey(p)));
    return picked;
  };
  const named = ["us", "canada", "uk"];
  const places = [
    ...DIASPORA_REGIONS.filter((r) => named.includes(r.key)).map((r) => ({ label: r.label as string, show: r.key as string | null, items: take((f) => f?.page === "diaspora" && f.filter === r.key, 3) })),
    { label: "Elsewhere", show: null, items: take((f) => f?.page === "diaspora" && !named.includes(f.filter), 3) },
  ].filter((c) => c.items.length);

  // Punjab in three plain headings. Each box leads with its newest story that has a picture the page doesn't show yet.
  const keyOf = (image: FrontImage) => (image ? (image.kind === "photo" ? image.source : image.file) : null);
  const used = new Set(featured.map((f) => keyOf(imageOf(f.article))));
  const subjects = [
    { label: "Sikh institutions", show: "institutions", topics: ["institutions"] },
    { label: "Life in Punjab", show: null, topics: ["society", "agriculture", "economy", "education", "culture", "regional"] },
    { label: "Politics", show: "politics", topics: ["politics"] },
  ].map(({ label, show, topics }) => {
    const mine = filed.filter((x) => !taken.has(pieceKey(x.piece)) && x.filed?.page === "punjab" && topics.includes(x.filed.filter)).map((x) => x.piece);
    const lead = mine.find((p) => own(p) && p.kind === "article" && p.image && !used.has(keyOf(p.image)));
    if (lead?.kind === "article") {
      used.add(keyOf(lead.image));
      taken.add(pieceKey(lead));
    }
    const items = [...(lead ? [lead] : []), ...take((f) => f?.page === "punjab" && topics.includes(f.filter), lead ? 2 : 3)];
    return { label, show: show as string | null, pictured: !!lead, items };
  }).filter((b) => b.items.length);
  // Pictures only when every box has one, so the boxes always match.
  const pictures = subjects.every((b) => b.pictured);

  // More Articles: what is left that readers would most want, each with a picture the page doesn't show yet, in full rows
  // of three. Party politics and officials' gestures stay in the Punjab section.
  const left = all.filter((p) => !taken.has(pieceKey(p)) && pullOf(p, p.date) >= 1).sort((a, b) => pullOf(b, newest) - pullOf(a, newest));
  const pictured: Piece[] = [];
  for (const p of left) {
    if (pictured.length >= 6 || p.kind !== "article" || !p.image || used.has(keyOf(p.image))) continue;
    used.add(keyOf(p.image));
    pictured.push(p);
  }
  const rows = Math.floor(pictured.length / 3) * 3;
  const more = rows ? pictured.slice(0, rows) : left.slice(0, 6);
  return { places, subjects, pictures, more };
}

/** One place or subject in its box: its name, a lead with a short summary, two more headlines, and the way to the rest. */
function NewsBox({ label, items, more, picture = false }: { label: string; items: Piece[]; more: { label: string; href: Href }; picture?: boolean }) {
  const { colors } = useTheme();
  const [lead, ...rest] = items;
  if (!lead) return null;
  return (
    <View style={[boxed(colors, false), { gap: SPACE.md }]}>
      <Text level={3} style={{ fontFamily: FONT.sansBold, fontSize: 12, letterSpacing: 0.9, textTransform: "uppercase", color: colors.accentInk }}>{label}</Text>
      <DeskLead piece={lead.kind === "article" && !picture ? { ...lead, image: null } : lead} size={17} aspect={1.75} />
      {rest.map((p) => (
        <View key={pieceKey(p)} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md }}>
          <DeskLine piece={p} />
        </View>
      ))}
      <View style={{ marginTop: "auto", paddingTop: SPACE.xs }}>
        <MoreLink {...more} />
      </View>
    </View>
  );
}

/** Everything under the featured stories: the diaspora by place, Punjab by subject, and more articles. */
function Below({ news, wide, narrow }: { news: ReturnType<typeof belowPlan>; wide: boolean; narrow: boolean }) {
  const { colors } = useTheme();
  const rowsOf = <T,>(items: T[], perRow: number) => Array.from({ length: Math.ceil(items.length / perRow) }, (_, r) => items.slice(r * perRow, (r + 1) * perRow));
  const boxes = (nodes: ReactNode[], perRow: number) =>
    rowsOf(nodes, perRow).map((row, r) => (
      <View key={r} style={{ flexDirection: "row", gap: SPACE.md }}>
        {row.map((node, n) => <View key={n} style={{ flex: 1, minWidth: 0 }}>{node}</View>)}
      </View>
    ));
  const placeMore = (p: { label: string; show: string | null }) => ({ label: p.show ? `More from ${p.show === "canada" ? "Canada" : `the ${p.label}`} ›` : "More from around the world ›", href: (p.show ? `/diaspora?show=${p.show}` : "/diaspora") as Href });
  const subjectMore = (b: { show: string | null }) => ({ label: b.show ? `More ${b.show === "politics" ? "Punjab politics" : "on Sikh institutions"} ›` : "More from Punjab ›", href: (b.show ? `/punjab?show=${b.show}` : "/punjab") as Href });
  if (narrow) {
    return (
      <View style={{ gap: SPACE.xxl }}>
        <PhoneSection title="Across the Diaspora" all={"/diaspora" as Href} groups={news.places.map((p) => ({ label: p.label, items: p.items, more: placeMore(p) }))} />
        <PhoneSection title="From Punjab" all={"/punjab" as Href} groups={news.subjects.map((b) => ({ label: b.label, items: b.items, more: subjectMore(b) }))} />
        {news.more.length ? (
          <View style={{ gap: SPACE.lg }}>
            <SectionHead title="More Articles" />
            <PhoneRows items={news.more} />
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ gap: SPACE.xl }}>
      {news.places.length ? (
        <View style={{ gap: SPACE.md }}>
          <SectionHead title="Across the Diaspora" link={{ label: "All diaspora news ›", href: "/diaspora" as Href }} />
          {boxes(
            news.places.map((p) => (
              <NewsBox key={p.label} label={p.label} items={p.items} more={placeMore(p)} />
            )),
            wide ? 4 : 2,
          )}
        </View>
      ) : null}
      {news.subjects.length ? (
        <View style={{ gap: SPACE.md }}>
          <SectionHead title="From Punjab" link={{ label: "All Punjab news ›", href: "/punjab" as Href }} />
          {boxes(
            news.subjects.map((b) => (
              <NewsBox key={b.label} label={b.label} items={b.items} picture={news.pictures} more={subjectMore(b)} />
            )),
            3,
          )}
        </View>
      ) : null}
      {news.more.length ? (
        <View style={{ gap: SPACE.md }}>
          <SectionHead title="More Articles" />
          {rowsOf(news.more, 3).map((row, r) => (
            <View key={r} style={{ flexDirection: "row", gap: SPACE.md }}>
              {[0, 1, 2].map((n) => <View key={n} style={{ flex: 1, minWidth: 0 }}>{row[n] ? <View style={boxed(colors, false)}><DeskLead piece={row[n]} size={16} aspect={2.1} dek={false} /></View> : null}</View>)}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ——— PREVIEW: the curated front (?layout=1, 2 or 3) ———
// Four treatments that work together: a typography-led feature, a
// photography-led article, an illustrated article, and a compact brief with
// an optional thumbnail. The two leads sit over two rich stories and an
// In Brief column, then a row of three with small side thumbnails.




/** A small picture beside a compact story. */
export function Thumb({ image, width, aspect }: { image: { file: string; alt: string }; width: number | `${number}%`; aspect: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width }}>
      <Image
        source={editionFileUrl(image.file)}
        style={{ width: "100%", aspectRatio: aspect, backgroundColor: colors.sunken }}
        contentFit="cover"
        transition={250}
        accessibilityLabel={image.alt}
      />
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
export function dayLabel(date: string) {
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
      if (briefIds.has(b.source.id) || GOVERNMENT_LINE.test(b.source.outlet)) continue;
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
      e.articles.map((a): Piece => ({ kind: "article", story: { edition: e, article: a }, image: imageOf(a), date: e.date, place: a.place !== undefined ? a.place : (a.sources[0]?.place ?? null), kicker: a.kicker, headline: a.headline })),
    )
    .filter((p) => !mainSlugs.has(pieceKey(p)))
    // News stays a week; a feature (good news in Community or Culture) may stay two.
    .filter((p) => p.kind === "article" && (ageOf(p.date) <= 7 || (p.story.article.tone === "good" && ["Community", "Culture"].includes(sectionOf(p.kicker, p.headline, p.place)))));
  const rank = (p: Piece) => (p.kind === "article" ? (p.image ? 0 : 1) : 2);
  // North America first among equals, then the wider diaspora.
  const weigh = (p: Piece) => REGION_WEIGHT[pieceRegion(p)];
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
    // At most two pieces of artwork below the main stories, so they never repeat down the page.
    if (p.kind === "article" && p.image?.kind === "art") {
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
  const text = piece.kind === "article" ? `${whenLabel(piece)}  ·  ${piece.story.article.readMinutes} min read` : `${whenLabel(piece)}  ·  ${outletName(piece.brief.source.outlet)} ›`;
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
    <Pressable {...external(piece.brief.source.url)} style={StyleSheet.flatten([{ gap: 7 }, style])}>
      {(state) => children(!!(state as { hovered?: boolean }).hovered)}
    </Pressable>
  );
}

function PieceHeadline({ piece, size, hovered, lines = 4, level = 3 }: { piece: Piece; size: number; hovered: boolean; lines?: number; level?: 2 | 3 }) {
  const { colors } = useTheme();
  return (
    <Text level={level} numberOfLines={lines} style={[{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.24), letterSpacing: -0.12, color: colors.ink, textDecorationLine: hovered ? "underline" : "none", textDecorationColor: colors.inkFaint }, BALANCE]}>
      {piece.headline}
    </Text>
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
                  <Picture picture={picture} bare aspect={lead ? 16 / 9 : 3 / 2} />
                </View>
              )}
              <Kicker article={article} art={art} />
              <Text level={3} style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * (lead ? 1.12 : 1.22)), letterSpacing: lead ? -0.5 : -0.12, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={3}>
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
  const page: PageRef = { key: storyKey(edition.date, article.slug), title: article.headline, kicker: article.kicker, image: picture?.art.file ?? null, published: edition.date };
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
          <Picture picture={{ art: article.map, kind: "map" }} />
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
        <Text level={1} style={[{ fontFamily: FONT.headline, fontSize: size, lineHeight: Math.round(size * 1.12), letterSpacing: narrow ? -0.3 : -0.8, color: colors.ink }, BALANCE]}>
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
        <PageBar page={page} />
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
        <FollowStory article={article} />

        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.xl, marginTop: SPACE.md, gap: SPACE.md }}>
          <Text style={[label, { color: colors.ink }]}>{`Sources  ·  ${article.sources.length}`}</Text>
          <View>
            {article.sources.map((src, n) => (
              <Pressable key={src.id} {...external(src.url)} style={{ flexDirection: "row", gap: SPACE.md, paddingVertical: SPACE.sm }}>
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
          {!!article.documents?.length && (
            <View>
              <Text style={[label, { color: colors.ink }]}>The original document</Text>
              {article.documents.map((d) => (
                <Pressable key={d.url} {...external(d.url)} style={{ paddingVertical: SPACE.sm }}>
                  <Text style={{ fontFamily: FONT.sans, fontSize: 13.5, lineHeight: 19, color: colors.accentInk }}>{`${d.title} (${new URL(d.url).hostname.replace(/^www\./, "")})`}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Text style={{ fontFamily: FONT.sans, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}>
            Sikhe wrote this story with AI from the reporting above. A checker removes any sentence whose numbers or quotations aren&apos;t in its sources.
          </Text>
        </View>

        <View style={{ marginTop: SPACE.xxl }}>
          <PageDiscussion page={page} />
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
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const [every, setEvery] = useState(false);
  const recent = (data ?? []).filter((e) => e.date !== current).slice(0, 10);
  // A phone shows a few until asked for the rest.
  const earlier = width < NARROW && !every ? recent.slice(0, 4) : recent;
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
      {earlier.length < recent.length ? <TextAction label="Show more papers" onPress={() => setEvery(true)} /> : null}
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

// ——— The Punjab and Diaspora pages ———
// Two pages built differently. Punjab goes by subject: a lead story beside the
// newest reports, then a band for each category with its name in the margin.
// Diaspora goes by country: the United States and Canada side by side, a band
// for the United Kingdom, then the smaller communities in columns. On both,
// a category opens as a list of its own with everything from the last month.

/** How many stories each page of a category's list shows. */
const DESK_PAGE = 14;

export type DeskKind = "punjab" | "diaspora";
type Category = { key: string; label: string; items: Piece[] };

/** The stories Sikhe wrote, newest first, each story once, so nothing on the news pages leads off the site; `taken` are stories already on the page. */
function distinctPieces(issues: Edition[], accept: (piece: Piece) => boolean, taken: FrontStory[] = []): Piece[] {
  const seen = new Set(taken.flatMap((f) => f.article.sources.map((s) => s.id)));
  const heads = taken.map((f) => f.article.headline);
  const out: Piece[] = [];
  const add = (piece: Piece, ids: string[]) => {
    if (!accept(piece) || ids.some((id) => seen.has(id)) || heads.some((h) => sameStory(h, piece.headline))) return;
    ids.forEach((id) => seen.add(id));
    heads.push(piece.headline);
    out.push(piece);
  };
  // Newest issue first, so the newest telling of a story wins.
  for (const e of [...issues].sort((a, b) => b.date.localeCompare(a.date))) {
    for (const a of e.articles) add({ kind: "article", story: { edition: e, article: a }, image: imageOf(a), date: e.date, place: a.place !== undefined ? a.place : (a.sources[0]?.place ?? null), kicker: a.kicker, headline: a.headline }, a.sources.map((s) => s.id));
  }
  return out;
}

/** The last month's reporting for one page, sorted into its categories. */
export function deskCategories(kind: DeskKind, issues: Edition[]): Category[] {
  const sorted = new Map<string, Piece[]>();
  for (const piece of distinctPieces(issues, (p) => fileStory(pieceFiling(p))?.page === kind)) {
    const { filter } = fileStory(pieceFiling(piece))!;
    sorted.set(filter, [...(sorted.get(filter) ?? []), piece]);
  }
  const all: readonly { key: string; label: string }[] = kind === "diaspora" ? DIASPORA_REGIONS : PUNJAB_TOPICS;
  return all.map((c) => ({ ...c, items: sorted.get(c.key) ?? [] })).filter((c) => c.items.length > 0);
}

/** Chooses each category's lead: its newest story with a picture not yet on the page, or its newest story. */
function deskPicker() {
  const used = new Set<string>();
  const keyOf = (image: NonNullable<FrontImage>) => (image.kind === "photo" ? image.source ?? image.file : image.file);
  return (items: Piece[]): { lead: Piece; rest: Piece[] } => {
    const fresh = items.find((p) => p.kind === "article" && p.image && !used.has(keyOf(p.image)));
    const lead = fresh ?? items.find((p) => p.kind === "article") ?? items[0]!;
    if (fresh?.kind === "article" && fresh.image) {
      used.add(keyOf(fresh.image));
      // Artwork redrawn from a photograph counts as that photograph, so the two never run together.
      const from = fresh.story.article.art?.sourceUrl;
      if (fresh.image.kind === "art" && from) used.add(from);
    }
    return { lead: !fresh && lead.kind === "article" ? { ...lead, image: null } : lead, rest: items.filter((p) => pieceKey(p) !== pieceKey(lead)) };
  };
}

/** A category's lead story: its picture above the words, or beside them. */
function DeskLead({ piece, size, aspect = 2.2, beside = false, dek = true }: { piece: Piece; size: number; aspect?: number; beside?: boolean; dek?: boolean }) {
  const { colors } = useTheme();
  const image = piece.kind === "article" ? piece.image : null;
  const summary = piece.kind === "article" ? piece.story.article.dek : piece.brief.text;
  return (
    <PieceLink piece={piece}>
      {(hovered) => (
        <View style={beside && image ? { flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start" } : { gap: 5 }}>
          {image ? <View style={beside ? { width: "44%" } : undefined}><FrontPicture image={image} aspect={aspect} /></View> : null}
          <View style={[{ gap: 5 }, beside && image ? { flex: 1, minWidth: 0 } : null]}>
            <PieceHeadline piece={piece} size={size} hovered={hovered} lines={4} />
            {dek ? (
              <Text numberOfLines={3} style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 19.5, color: colors.inkSoft }}>
                {clampWords(summary, 26)}
              </Text>
            ) : null}
            <PieceMeta piece={piece} />
          </View>
        </View>
      )}
    </PieceLink>
  );
}

/** A headline and its date, for the lists inside a category. */
function DeskLine({ piece }: { piece: Piece }) {
  return (
    <PieceLink piece={piece}>
      {(hovered) => (
        <View style={{ gap: 4 }}>
          <PieceHeadline piece={piece} size={15} hovered={hovered} lines={3} />
          <PieceMeta piece={piece} />
        </View>
      )}
    </PieceLink>
  );
}

/** A thin box for one story: its headline, a line or two of summary (none in the slimmest) and the date. The whole box opens it. */
function DeskBox({ piece, summary }: { piece: Piece; summary: 0 | 1 | 2 }) {
  const { colors } = useTheme();
  return (
    <PieceLink piece={piece} style={{ flexGrow: 1 }}>
      {(hovered) => (
        <View style={[boxed(colors, hovered), { gap: 5 }]}>
          <PieceHeadline piece={piece} size={summary ? 17 : 15.5} hovered={hovered} lines={3} />
          {summary ? <Text numberOfLines={summary} style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 19.5, color: colors.inkSoft }}>
            {piece.kind === "article" ? piece.story.article.dek : piece.brief.text}
          </Text> : null}
          <PieceMeta piece={piece} />
        </View>
      )}
    </PieceLink>
  );
}

type Open = (key: string) => void;
const moreLabel = (c: Category) => `All ${c.items.length} stories ›`;

/** One of the Punjab page's columns: its name, a story with its picture, then more stories with a small picture beside each, divided by thin rules. */
function PunjabColumn({ label, lead, rest, thumb }: { label: string; lead: Piece; rest: Piece[]; thumb: number }) {
  const { colors } = useTheme();
  const image = lead.kind === "article" ? lead.image : null;
  return (
    <View style={{ gap: SPACE.lg }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 20, lineHeight: 26, color: colors.ink }}>{label}</Text>
      <PieceLink piece={lead}>
        {(hovered) => (
          <View style={{ gap: SPACE.sm }}>
            {image ? <FrontPicture image={image} aspect={1.75} /> : null}
            <PieceHeadline piece={lead} size={19} hovered={hovered} lines={4} />
            <Text numberOfLines={image ? 3 : 6} style={{ fontFamily: FONT.serif, fontSize: 14.5, lineHeight: 21, color: colors.inkSoft }}>
              {clampWords(lead.kind === "article" ? lead.story.article.dek : lead.brief.text, image ? 20 : 45)}
            </Text>
            <QuietDate piece={lead} />
          </View>
        )}
      </PieceLink>
      {rest.map((p) => (
        <View key={pieceKey(p)} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg }}>
          <PieceLink piece={p}>
            {(hovered) => (
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: thumb < 100 ? SPACE.md : SPACE.lg }}>
                <View style={{ flex: 1, minWidth: 0, gap: 7 }}>
                  <PieceHeadline piece={p} size={thumb < 100 ? 15.5 : 17} hovered={hovered} lines={5} />
                  <QuietDate piece={p} />
                </View>
                {p.kind === "article" && p.image ? <Thumb image={p.image} width={thumb} aspect={1.35} /> : null}
              </View>
            )}
          </PieceLink>
        </View>
      ))}
    </View>
  );
}

/** A story's date in small plain type, after its subject when that isn't already clear. */
function QuietDate({ piece, subject }: { piece: Piece; subject?: string }) {
  const { colors } = useTheme();
  const when = whenLabel(piece);
  return (
    <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, lineHeight: 16, color: colors.inkFaint }}>
      {subject ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 11.5, color: colors.accentInk }}>{`${subject}   `}</Text> : null}
      {when}
    </Text>
  );
}

/** Punjab: a top story, then politics, life in Punjab and the rest of India in three matching columns. Each story shows once. */
function PunjabFront({ categories, wide }: { categories: Category[]; open: Open; wide: boolean }) {
  const { colors } = useTheme();
  const pick = deskPicker();
  const newestFirst = (items: Piece[]) => [...items].sort((a, b) => b.date.localeCompare(a.date));
  const of = (accept: (key: string) => boolean) => newestFirst(categories.filter((c) => accept(c.key)).flatMap((c) => c.items));
  const home = of((k) => k !== "india");
  const all = home.length ? home : of(() => true);
  if (!all.length) return null;
  // The top story is the one readers would most want from the last week, not simply the newest.
  const newest = all[0]!.date;
  const { lead } = pick(all.filter((p) => daysBetween(newest, p.date) <= 7).sort((a, b) => pullOf(b, newest) - pullOf(a, newest)));
  const image = lead.kind === "article" ? lead.image : null;
  const subject = categories.find((c) => c.items.some((p) => pieceKey(p) === pieceKey(lead)))?.label;
  const columns = [
    { label: "Politics", items: of((k) => k === "politics") },
    { label: "Life in Punjab", items: of((k) => k !== "politics" && k !== "india") },
    { label: "Elsewhere in India", items: of((k) => k === "india") },
  ].flatMap(({ label, items }) => {
    const left = items.filter((p) => pieceKey(p) !== pieceKey(lead));
    if (!left.length) return [];
    const { lead: first, rest } = pick(left);
    // Of the newest few, those with a picture of their own come first; the rest run as plain headlines.
    const few = rest.slice(0, 6).map((p) => pick([p]).lead);
    const pictured = few.filter((p) => p.kind === "article" && p.image);
    return [{ label, lead: first, rest: [...pictured, ...few.filter((p) => !pictured.includes(p))].slice(0, 3) }];
  });
  return (
    <View style={{ gap: SPACE.xxl + 4 }}>
      <PieceLink piece={lead}>
        {(hovered) => (
          <View style={!image ? { gap: SPACE.md } : { flexDirection: "row", alignItems: "center", gap: wide ? SPACE.xxl + 4 : SPACE.xl }}>
            {image ? <View style={{ flex: 1.35, minWidth: 0 }}><FrontPicture image={image} aspect={wide ? 2.5 : 2.1} artTop="9%" /></View> : null}
            <View style={[{ gap: SPACE.md }, !image ? null : { flex: 1, minWidth: 0 }]}>
              <QuietDate piece={lead} subject={subject} />
              <PieceHeadline level={2} piece={lead} size={wide ? 29 : 23} hovered={hovered} lines={5} />
              <Text numberOfLines={5} style={{ fontFamily: FONT.serif, fontSize: wide ? 16 : 14.5, lineHeight: wide ? 23.5 : 21, color: colors.inkSoft }}>
                {clampWords(lead.kind === "article" ? lead.story.article.dek : lead.brief.text, 36)}
              </Text>
            </View>
          </View>
        )}
      </PieceLink>
      <View style={{ gap: wide ? 36 : SPACE.xl, flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.xl }}>
        {columns.map((c) => (
          <View key={c.label} style={{ flex: 1, minWidth: 0 }}>
            <PunjabColumn {...c} thumb={wide ? 112 : 76} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Either page on a phone: one big story, then each country or subject under its own heading. Each story shows once. */
function PhoneDesk({ kind, categories, open }: { kind: DeskKind; categories: Category[]; open: Open }) {
  const all = categories.filter((c) => c.key !== "india").flatMap((c) => c.items).sort((a, b) => b.date.localeCompare(a.date));
  const pool = all.length ? all : categories.flatMap((c) => c.items);
  const newest = pool[0]!.date;
  const { lead } = deskPicker()(pool.filter((p) => daysBetween(newest, p.date) <= 7).sort((a, b) => pullOf(b, newest) - pullOf(a, newest)));
  const image = lead.kind === "article" ? lead.image : null;
  return (
    <View style={{ gap: SPACE.xxl }}>
      <PieceLink piece={lead}>
        {(hovered) => (
          <View style={{ gap: 6 }}>
            {image ? <FrontPicture image={image} aspect={1.88} /> : null}
            <PieceKicker piece={lead} />
            <PieceHeadline level={2} piece={lead} size={25} hovered={hovered} lines={5} />
            <PieceMeta piece={lead} />
          </View>
        )}
      </PieceLink>
      {categories.map((c, n) => {
        const items = c.items.filter((p) => pieceKey(p) !== pieceKey(lead)).slice(0, kind === "diaspora" && n > 1 ? 2 : 3);
        if (!items.length) return null;
        return (
          <View key={c.key} style={{ gap: SPACE.lg }}>
            <SectionHead title={c.label} />
            <PhoneRows items={items} shown={[pictureId(image)]} />
            {c.items.length > items.length + 1 ? <TextAction label={moreLabel(c)} onPress={() => open(c.key)} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** One country's column: its name, its lead, and more stories in thin boxes; slimmer ones for the smaller communities. */
function CountryColumn({ category, pick, open, big, count }: { category: Category; pick: ReturnType<typeof deskPicker>; open: Open; big: boolean; count: number }) {
  const { lead, rest } = pick(category.items);
  const lines = rest.slice(0, count);
  return (
    <View style={{ gap: SPACE.md }}>
      <CountryName label={category.label} big={big} />
      <DeskLead piece={lead} size={big ? 20 : 16.5} aspect={big ? 1.85 : 1.5} dek={big} />
      {lines.map((p) => <DeskBox key={pieceKey(p)} piece={p} summary={big ? 2 : 0} />)}
      {category.items.length > lines.length + 1 ? <TextAction label={moreLabel(category)} onPress={() => open(category.key)} /> : null}
    </View>
  );
}

function CountryName({ label, big }: { label: string; big: boolean }) {
  const { colors } = useTheme();
  return <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: big ? 24 : 17, lineHeight: big ? 30 : 23, color: colors.ink }}>{label}</Text>;
}

/** The United States and Canada side by side: two leads, then their stories in thin boxes that match across each row. */
function LeadingCountries({ countries, pick, open }: { countries: Category[]; pick: ReturnType<typeof deskPicker>; open: Open }) {
  const COUNT = 5;
  const columns = countries.map((c) => ({ category: c, ...pick(c.items) }));
  const depth = Math.min(COUNT, Math.max(...columns.map((c) => c.rest.length)));
  const cells = (render: (c: (typeof columns)[number]) => ReactNode) => columns.map((c) => <View key={c.category.key} style={{ flex: 1, minWidth: 0 }}>{render(c)}</View>);
  return (
    <View style={{ gap: SPACE.lg }}>
      <Columns gap={18}>
        {columns.map((c) => (
          <View key={c.category.key} style={{ gap: SPACE.md }}>
            <CountryName label={c.category.label} big />
            <DeskLead piece={c.lead} size={20} aspect={1.95} />
          </View>
        ))}
      </Columns>
      <View style={{ gap: SPACE.md }}>
        {Array.from({ length: depth }, (_, r) => (
          <View key={r} style={{ flexDirection: "row", gap: SPACE.md }}>
            {cells((c) => (c.rest[r] ? <DeskBox piece={c.rest[r]} summary={1} /> : null))}
          </View>
        ))}
        <View style={{ flexDirection: "row", gap: SPACE.md }}>
          {cells((c) => (c.category.items.length > COUNT + 1 ? <TextAction label={moreLabel(c.category)} onPress={() => open(c.category.key)} /> : null))}
        </View>
      </View>
    </View>
  );
}

/** Diaspora, by country. */
function DiasporaFront({ categories, open, wide }: { categories: Category[]; open: Open; wide: boolean }) {
  const { colors } = useTheme();
  const pick = deskPicker();
  const band: ViewStyle = { borderTopWidth: 2, borderTopColor: colors.rule, paddingTop: SPACE.md };
  const main = categories.filter((c) => c.key === "us" || c.key === "canada");
  const uk = categories.find((c) => c.key === "uk");
  const others = categories.filter((c) => !main.includes(c) && c !== uk);
  const ukPick = uk && pick(uk.items);
  const ukLines = ukPick ? ukPick.rest.slice(0, 6) : [];
  // The smaller communities share a row; those with only a story or two are stacked in its last column.
  const full = others.filter((c) => c.items.length > 3);
  const small = others.filter((c) => c.items.length <= 3);
  const columns = [...full.map((c) => [c]), ...(small.length ? [small] : [])];
  return (
    <View style={{ gap: SPACE.xl }}>
      {main.length ? <LeadingCountries countries={main} pick={pick} open={open} /> : null}
      {uk && ukPick ? (
        <View style={[band, { gap: SPACE.md }]}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: SPACE.md }}>
            <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 24, lineHeight: 30, color: colors.ink }}>{uk.label}</Text>
            {uk.items.length > ukLines.length + 1 ? <TextAction label={moreLabel(uk)} onPress={() => open(uk.key)} /> : null}
          </View>
          <View style={{ flexDirection: "row", gap: SPACE.lg }}>
            <View style={{ flex: ukLines.length ? 1.15 : 1, minWidth: 0 }}><DeskLead piece={ukPick.lead} size={20} aspect={1.65} /></View>
            {ukLines.length ? (
              <View style={{ flex: 2, minWidth: 0, gap: SPACE.md }}>
                {Array.from({ length: Math.ceil(ukLines.length / 2) }, (_, r) => ukLines.slice(r * 2, r * 2 + 2)).map((row) => (
                  <View key={pieceKey(row[0]!)} style={{ flexDirection: "row", gap: SPACE.md, flexGrow: 1 }}>
                    {row.map((p) => <View key={pieceKey(p)} style={{ flex: 1, minWidth: 0 }}><DeskBox piece={p} summary={2} /></View>)}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {columns.length ? (
        <View style={band}>
          <Columns gap={wide ? 24 : 18}>
            {columns.map((stack) => (
              <View key={stack[0]!.key} style={{ gap: SPACE.xl }}>
                {stack.map((c) => <CountryColumn key={c.key} category={c} pick={pick} open={open} big={false} count={3} />)}
              </View>
            ))}
          </Columns>
        </View>
      ) : null}
    </View>
  );
}

/** Everything in one category from the last month, in pages. */
function CategoryList({ category, narrow }: { category: Category; narrow: boolean }) {
  const { colors } = useTheme();
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(category.items.length / DESK_PAGE));
  const at = Math.min(page, pages - 1);
  const list = category.items.slice(at * DESK_PAGE, (at + 1) * DESK_PAGE);
  const half = Math.ceil(list.length / 2);
  return (
    <View style={{ gap: SPACE.md }}>
      <SectionHead title={category.label} note={`${category.items.length} ${category.items.length === 1 ? "story" : "stories"} from the last month, newest first`} />
      {narrow ? <PhoneRows items={list} /> : list.length < 4 ? (
        <Ruled items={list} render={(p) => <DiasporaItem piece={p} />} />
      ) : (
        <Columns gap={28}>
          {[<Ruled key="a" items={list.slice(0, half)} render={(p) => <DiasporaItem piece={p} />} />, <Ruled key="b" items={list.slice(half)} render={(p) => <DiasporaItem piece={p} />} />]}
        </Columns>
      )}
      {pages > 1 && (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md }}>
          <TextAction label="‹ Newer" disabled={at === 0} onPress={() => setPage(at - 1)} />
          <Text variant="meta" color="inkFaint">Page {at + 1} of {pages}</Text>
          <TextAction label="Older ›" disabled={at + 1 >= pages} onPress={() => setPage(at + 1)} />
        </View>
      )}
    </View>
  );
}

/** A Punjab or Diaspora page. */
export function Desk({ kind, edition }: { kind: DeskKind; edition: Edition }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const narrow = width < NARROW;
  const earlier = useEarlierEditions(edition.date, 30);
  const { show } = useLocalSearchParams<{ show?: string }>();
  const bar = useRef<ComponentRef<typeof View>>(null);
  const categories = deskCategories(kind, [edition, ...earlier]);
  const chosen = categories.find((c) => c.key === show);
  const open = (key: string | null) => {
    router.setParams({ show: key ?? undefined });
    // Opened from far down the page, the list starts at its top.
    if (Platform.OS === "web") (bar.current as unknown as HTMLElement | null)?.scrollIntoView?.({ block: "start" });
  };
  const Front = kind === "punjab" ? PunjabFront : DiasporaFront;
  if (narrow) {
    return (
      <View style={{ gap: SPACE.lg }}>
        <View ref={bar} style={{ gap: SPACE.xs }}>
          {kind === "punjab" ? <Text level={1} style={{ fontFamily: FONT.serifBold, fontSize: 28, lineHeight: 35, color: colors.ink }}>Punjab</Text> : null}
          <PhoneTabs items={[{ key: "all", label: "All" }, ...categories]} chosen={chosen?.key ?? "all"} onChoose={(key) => open(key === "all" ? null : key)} />
        </View>
        {chosen ? <CategoryList key={chosen.key} category={chosen} narrow /> : categories.length ? <PhoneDesk kind={kind} categories={categories} open={open} /> : <Text variant="small" color="inkFaint">No stories here in the last month.</Text>}
        <PaperNote />
      </View>
    );
  }
  const tabs = [
    <TextAction key="all" label="All" active={!chosen} onPress={() => open(null)} />,
    ...categories.map((c) => <TextAction key={c.key} label={c.label} active={c === chosen} onPress={() => open(c.key)} />),
  ];
  return (
    <View style={{ gap: SPACE.lg }}>
      {kind === "punjab" ? (
        <View ref={bar} style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "baseline" : "flex-start", justifyContent: "space-between", gap: SPACE.sm, paddingBottom: SPACE.xs }}>
          <Text level={1} style={{ fontFamily: FONT.serifBold, fontSize: 30, lineHeight: 38, color: colors.ink }}>Punjab</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.xl, rowGap: SPACE.sm }} accessibilityRole="tablist">{tabs}</View>
        </View>
      ) : (
        <View ref={bar} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.lg, rowGap: SPACE.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingBottom: SPACE.sm }} accessibilityRole="tablist">{tabs}</View>
      )}
      {chosen ? <CategoryList key={chosen.key} category={chosen} narrow={false} /> : categories.length ? <Front categories={categories} open={open} wide={wide} /> : <Text variant="small" color="inkFaint">No stories here in the last month.</Text>}
      <PaperNote />
    </View>
  );
}
