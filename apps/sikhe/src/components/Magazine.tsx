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

/** Inside pages start at A2, in front-page order. */
const pageOf = (edition: Edition, article: EditionArticle) => `A${edition.articles.indexOf(article) + 2}`;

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
function Picture({ picture, compact = false }: { picture: { art: EditionArt; kind: "illustration" | "map" } | null; compact?: boolean }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!picture || failed) return null;
  const { art, kind } = picture;
  return (
    <View style={{ gap: 5 }}>
      <View style={{ width: "100%", aspectRatio: kind === "map" ? 1200 / 750 : 3 / 2, backgroundColor: colors.sunken, overflow: "hidden" }}>
        <Image source={editionFileUrl(art.file)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={250} accessibilityLabel={art.alt} onError={() => setFailed(true)} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: SPACE.md }}>
        {!compact && kind === "illustration" ? (
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: 12.5, lineHeight: 17, color: colors.inkSoft, flex: 1 }}>{art.caption}</Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Text variant="meta" color="inkFaint" style={{ fontSize: 9, letterSpacing: 0.4, textTransform: "uppercase" }}>
          {kind === "map" ? "Map: Sikhe · Natural Earth" : "Illustration: AI, for Sikhe"}
        </Text>
      </View>
    </View>
  );
}

/** The section and, where there is one, the place: "JUSTICE · MOHALI". */
function Kicker({ article, art, center }: { article: EditionArticle; art: Art; center?: boolean }) {
  const place = datelineOf(article, art);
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

/** A short centred rule between a headline's decks. */
function DeckRule() {
  const { colors } = useTheme();
  return <View style={{ width: 36, height: 1, backgroundColor: colors.inkFaint, alignSelf: "center", marginVertical: 2 }} />;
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

type Head = { size: number; deck: number };
const HEADS = { card: { size: 21, deck: 14.5 }, lead: { size: 40, deck: 18 }, leadTablet: { size: 34, deck: 17 }, phone: { size: 24, deck: 15.5 }, leadPhone: { size: 30, deck: 16.5 } } satisfies Record<string, Head>;

/**
 * A story on the front page, always in the same order so the page reads as
 * one system: picture, section, headline, deck, byline, the opening, and the
 * link to the rest. Everything is set flush left.
 */
function FrontStory({ edition, article, art, head, cols = 1, budget, text = 14.5, headline, picture = true }: { edition: Edition; article: EditionArticle; art: Art; head: Head; cols?: number; budget: number; text?: number; headline?: string; picture?: boolean }) {
  const { colors } = useTheme();
  const paras = opening(article.paragraphs, budget);
  const dateline = datelineOf(article, art);
  const split = columns(paras, cols);
  return (
    <View style={{ gap: SPACE.sm }}>
      {picture && (
        <View style={{ marginBottom: 4 }}>
          <Picture picture={pictureOf(article)} compact />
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
      <View style={{ marginTop: 2 }}>
        {split.length > 1 ? (
          <Columns>{split.map((c, n) => <Body key={n} paragraphs={c} dateline={n === 0 ? dateline : null} size={text} justify={false} />)}</Columns>
        ) : (
          <Body paragraphs={paras} dateline={dateline} size={text} justify={false} />
        )}
      </View>
      <Jump edition={edition} article={article} />
    </View>
  );
}

/** The line under the nameplate, between rules: the issue, the date, and that it's written by AI. */
function Folio({ edition }: { edition: Edition }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < NARROW;
  const { data } = useCalendar(edition.date, 1);
  const style = { fontFamily: FONT.sansBold, fontSize: 9.5, letterSpacing: 1, textTransform: "uppercase" } as const;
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
  // Rows that come out even: four stories run four across, not three and one.
  const perRow = narrow ? 1 : wide ? (rest.length % 4 === 0 && rest.length % 3 !== 0 ? 4 : 3) : 2;
  const card = (x: EditionArticle) => <FrontStory edition={edition} article={x} art={art} head={narrow ? HEADS.phone : HEADS.card} budget={narrow ? 420 : 520} text={narrow ? 16 : 14.5} />;

  return (
    <View style={{ gap: narrow ? SPACE.xl : SPACE.xxl }}>
      <Folio edition={edition} />
      {narrow ? (
        <FrontStory edition={edition} article={lead} art={art} head={HEADS.leadPhone} budget={700} text={16} headline={leadHead} />
      ) : wide ? (
        <Columns gap={22} weights={[3, 2]}>
          {[
            <Picture key="p" picture={pictureOf(lead)} />,
            <FrontStory key="s" edition={edition} article={lead} art={art} head={HEADS.lead} budget={650} text={15} headline={leadHead} picture={false} />,
          ]}
        </Columns>
      ) : (
        <View style={{ gap: SPACE.lg }}>
          <Picture picture={pictureOf(lead)} />
          <FrontStory edition={edition} article={lead} art={art} head={HEADS.leadTablet} budget={1400} cols={2} text={15} headline={leadHead} picture={false} />
        </View>
      )}
      {rest.length > 0 && (
        <View style={{ gap: SPACE.lg }}>
          <SectionHead title="Today's Stories" note={narrow ? undefined : "Each one written in full on its own page"} />
          <Grid items={rest} perRow={perRow} keyOf={(x) => x.slug} render={card} />
        </View>
      )}
      {edition.briefs.length > 0 && <BriefsStrip briefs={edition.briefs} perRow={narrow ? 1 : wide ? 4 : 2} />}
      <Text variant="meta" color="inkFaint" style={{ textAlign: "center", fontSize: 10 }}>
        Every story in this paper is written by AI from the publishers&apos; own reporting, which each one lists and links. Illustrations are made by AI and maps by Sikhe.
      </Text>
    </View>
  );
}

/** One of the paper's stories on its own page, set like a newspaper article. */
export function ArticlePage({ edition, article }: { edition: Edition; article: EditionArticle }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < NARROW;
  const art = useSourceArt();
  const dateline = datelineOf(article, art);
  const size = narrow ? 30 : 44;
  const body: TextStyle = { fontFamily: FONT.serif, fontSize: narrow ? 17.5 : 19, lineHeight: narrow ? 29 : 32, color: colors.ink };
  // The pull quote sits after the third paragraph, in long enough stories.
  const pullAt = article.pullQuote && article.paragraphs.length >= 6 ? 3 : -1;
  const others = edition.articles.filter((a) => a.slug !== article.slug);
  const text = { width: "100%", maxWidth: 660, alignSelf: "center" } as const;
  return (
    <View style={{ gap: SPACE.xl }}>
      <View style={[styles.pageLine, { borderBottomColor: colors.rule }]}>
        <Text style={{ fontFamily: FONT.serifBold, fontSize: 15, color: colors.ink }}>{pageOf(edition, article)}</Text>
        <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold, fontSize: 9.5, letterSpacing: 1, textTransform: "uppercase", flexShrink: 1, textAlign: "center" }} numberOfLines={1}>
          {`Sikhe  ·  ${dateLine(edition.date)}`}
        </Text>
        <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold, fontSize: 9.5, letterSpacing: 1, textTransform: "uppercase" }}>{`No. ${edition.issue}`}</Text>
      </View>

      <View style={{ gap: SPACE.md, maxWidth: 860, width: "100%", alignSelf: "center" }}>
        <Kicker article={article} art={art} center />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: Math.round(size * 1.1), letterSpacing: -0.6, color: colors.ink, textAlign: "center" }}>
          {article.headline}
        </Text>
        <Text style={{ fontFamily: FONT.displayItalic, fontSize: narrow ? 18 : 21, lineHeight: narrow ? 25 : 29, color: colors.ink, textAlign: "center", maxWidth: 680, alignSelf: "center" }}>{article.dek}</Text>
        <DeckRule />
        <Byline article={article} />
        <Text variant="meta" color="inkFaint" style={{ textAlign: "center", fontSize: 10.5 }}>{`${dateLine(edition.date)}  ·  ${article.readMinutes} min read`}</Text>
      </View>

      <View style={{ maxWidth: 860, width: "100%", alignSelf: "center" }}>
        <Picture picture={pictureOf(article)} />
      </View>

      <View style={text}>
        {article.paragraphs.map((p, n) => (
          <View key={n}>
            {p.subhead ? <Text style={{ fontFamily: FONT.serifBold, fontSize: narrow ? 19 : 21, lineHeight: 28, color: colors.ink, marginTop: SPACE.lg, marginBottom: SPACE.sm }}>{p.subhead}</Text> : null}
            <Text style={[body, { marginBottom: SPACE.lg }]}>
              {n === 0 && dateline ? <Text style={[body, { fontFamily: FONT.sansBold, fontSize: (body.fontSize ?? 19) - 3, letterSpacing: 0.5 }]}>{`${dateline} — `}</Text> : null}
              {p.text}
              {n === article.paragraphs.length - 1 ? <Text style={[body, { color: colors.accent }]}>{"  ■"}</Text> : null}
            </Text>
            {n === 3 && article.art && article.map ? (
              <View style={{ marginBottom: SPACE.xl, gap: 4 }}>
                <Text variant="label" color="inkSoft" style={{ fontSize: 9.5 }}>
                  Where it happened
                </Text>
                <Picture picture={{ art: article.map, kind: "map" }} compact />
              </View>
            ) : null}
            {n + 1 === pullAt && (
              <View style={[styles.pull, { borderColor: colors.rule }]}>
                <Text style={{ fontFamily: FONT.displayItalic, fontSize: narrow ? 22 : 26, lineHeight: narrow ? 30 : 35, color: colors.ink, textAlign: "center" }}>{article.pullQuote}</Text>
              </View>
            )}
          </View>
        ))}
      </View>

      <View style={[text, { gap: SPACE.sm }]}>
        <View style={[styles.stripHead, { borderTopColor: colors.rule, borderBottomColor: colors.line }]}>
          <Text style={{ fontFamily: FONT.serifBold, fontSize: 15, color: colors.ink }}>Sources</Text>
        </View>
        {article.sources.map((s) => (
          <Pressable key={s.id} accessibilityRole="link" onPress={() => openStory(s)} style={{ paddingVertical: 3 }}>
            <Text variant="small">
              <Text variant="small" color="ink" style={{ fontFamily: FONT.sansBold }}>
                {outletName(s.outlet)}
              </Text>
              {`  ${s.title} `}
              <Text variant="small" color="accentInk">
                ›
              </Text>
            </Text>
          </Pressable>
        ))}
        <Text variant="meta" color="inkFaint" style={{ marginTop: SPACE.sm }}>
          Sikhe wrote this story with AI from the reporting above. A checker removes any sentence whose numbers or quotations aren&apos;t in its sources.
        </Text>
      </View>

      {others.length > 0 && (
        <View style={[text, { gap: SPACE.md }]}>
          <View style={[styles.stripHead, { borderTopColor: colors.rule, borderBottomColor: colors.line }]}>
            <Text style={{ fontFamily: FONT.serifBold, fontSize: 15, color: colors.ink }}>More in Today&apos;s Paper</Text>
          </View>
          {others.map((a) => (
            <Link key={a.slug} href={articleHref(edition.date, a.slug)} asChild>
              <Pressable accessibilityRole="link" style={StyleSheet.flatten([styles.entry, { borderBottomColor: colors.line }])}>
                <Kicker article={a} art={art} />
                <Text style={{ fontFamily: FONT.serifBold, fontSize: 18, lineHeight: 23, color: colors.ink }}>{a.headline}</Text>
                <Text variant="meta" color="inkFaint">{`Page ${pageOf(edition, a)}  ·  ${a.readMinutes} min read`}</Text>
              </Pressable>
            </Link>
          ))}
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
  pageLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: SPACE.md, borderBottomWidth: 3, paddingBottom: 6 },
  stripHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: SPACE.md, borderTopWidth: 3, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  pull: { borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: SPACE.lg, marginBottom: SPACE.lg, marginHorizontal: SPACE.xl },
  entry: { gap: 4, paddingVertical: SPACE.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
