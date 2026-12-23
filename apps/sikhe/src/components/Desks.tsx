import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useEarlierEditions, type Edition } from "@/lib/api";
import { deskOf, DIASPORA_REGIONS, diasporaRegionOf, PUNJAB_TOPICS, punjabTopicOf, type Desk, type DeskStory, type DiasporaRegion } from "@/lib/desks";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE, WIDE } from "@/theme/tokens";
import { MostDiscussed, TextAction } from "./Discussions";
import { Columns, DiasporaItem, FrontPicture, imageOf, isoDay, PieceHeadline, pieceKey, PieceKicker, PieceLink, PieceMeta, PieceText, Ruled, sameStory, Thumb, type Piece } from "./Magazine";
import { Text } from "./Text";

/**
 * The Punjab and Diaspora pages. Each has its own look, so neither is mistaken
 * for the other or for Today: Punjab is news from home, on wheat, with one
 * large lead and then the subjects; the Diaspora is the Sikh world, a map on
 * navy, then a row for each country. Both draw on the last month's issues, and
 * every story keeps the day it was published.
 */

/** How many earlier issues the pages draw on, and how many stories a full list shows at a time. */
const ISSUES = 30;
const LIST_PAGE = 12;

type DeskPiece = Piece & { about: DeskStory; desk: Desk };

/** The last month's stories with a page of their own, newest first, each once. */
function deskPieces(issues: Edition[]): DeskPiece[] {
  const seen = new Set<string>();
  const heads: string[] = [];
  const out: DeskPiece[] = [];
  const add = (ids: string[], about: DeskStory, piece: Piece) => {
    const desk = deskOf(about);
    if (!desk || ids.some((id) => seen.has(id)) || heads.some((h) => sameStory(h, about.headline))) return;
    ids.forEach((id) => seen.add(id));
    heads.push(about.headline);
    out.push({ ...piece, about, desk });
  };
  // Newest issue first, so the newest telling of a story wins.
  for (const e of [...issues].sort((a, b) => b.date.localeCompare(a.date))) {
    for (const a of e.articles) {
      const about = { headline: a.headline, body: [a.dek, ...a.paragraphs.slice(0, 3).map((p) => p.text)].join(" "), places: a.sources.map((s) => s.place) };
      add(a.sources.map((s) => s.id), about, { kind: "article", story: { edition: e, article: a }, image: imageOf(a), date: e.date, place: a.sources[0]?.place ?? null, kicker: a.kicker, headline: a.headline });
    }
    for (const b of e.briefs) {
      const at = b.source.publishedAt ?? `${e.date}T12:00:00Z`;
      const day = isoDay(new Date(at));
      add([b.source.id], { headline: b.headline, body: b.text, places: [b.source.place] }, { kind: "brief", brief: b, date: day > e.date ? e.date : day, at, place: b.source.place ?? null, kicker: b.kicker, headline: b.headline });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Sorts stories under their headings, keeping their order. */
function groupBy<K extends string>(pieces: DeskPiece[], keyOf: (p: DeskPiece) => K): Map<K, DeskPiece[]> {
  const groups = new Map<K, DeskPiece[]>();
  for (const p of pieces) groups.set(keyOf(p), [...(groups.get(keyOf(p)) ?? []), p]);
  return groups;
}

const pictureKey = (p: DeskPiece) => (p.kind === "article" && p.image ? (p.image.kind === "photo" ? p.image.source : p.image.file) : null);

/** A story with a picture for a section to open on, then the rest in order. One already shown on the page is passed over. */
function leadFirst(pieces: DeskPiece[], used: Set<string>): { lead: DeskPiece | undefined; rest: DeskPiece[] } {
  const pictured = pieces.find((p) => pictureKey(p) && !used.has(pictureKey(p)!));
  if (pictured) used.add(pictureKey(pictured)!);
  const lead = pictured ?? pieces.find((p) => p.kind === "article") ?? pieces[0];
  return { lead, rest: pieces.filter((p) => p !== lead) };
}
/** Marks the pictures a list shows, so a section further down doesn't open on the same one. */
function newestPictures(pieces: DeskPiece[], used: Set<string>) {
  for (const p of pieces) if (pictureKey(p)) used.add(pictureKey(p)!);
}
const pictureOf = (p: DeskPiece) => (p.kind === "article" ? p.image : null);

/** A headline and its day, for lists. */
function TextItem({ piece, size = 15, kicker = false }: { piece: Piece; size?: number; kicker?: boolean }) {
  return (
    <PieceLink piece={piece} style={{ gap: 3 }}>
      {(hovered) => (
        <>
          {kicker ? <PieceKicker piece={piece} /> : null}
          <PieceHeadline piece={piece} size={size} hovered={hovered} lines={3} />
          <PieceMeta piece={piece} />
        </>
      )}
    </PieceLink>
  );
}

/** Every story in a section, a page at a time. */
function FullList({ title, pieces, narrow, tint, back, onBack }: { title: string; pieces: DeskPiece[]; narrow: boolean; tint: string; back: string; onBack: () => void }) {
  const { colors } = useTheme();
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(pieces.length / LIST_PAGE));
  const list = pieces.slice(page * LIST_PAGE, page * LIST_PAGE + LIST_PAGE);
  const half = Math.ceil(list.length / 2);
  const column = (items: DeskPiece[]) => <Ruled items={items} render={(p) => <DiasporaItem piece={p} />} />;
  return (
    <View style={{ gap: SPACE.lg }}>
      <TextAction label={`‹ ${back}`} onPress={onBack} />
      <View style={{ borderBottomWidth: 2, borderBottomColor: tint, paddingBottom: SPACE.sm, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: SPACE.md }}>
        <Text variant="display" accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</Text>
        <Text variant="meta" color="inkFaint">{pieces.length === 1 ? "1 story this month" : `${pieces.length} stories this month`}</Text>
      </View>
      {narrow || list.length < 4 ? column(list) : <Columns gap={28}>{[<View key="a">{column(list.slice(0, half))}</View>, <View key="b">{column(list.slice(half))}</View>]}</Columns>}
      {pages > 1 && (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md }}>
          <TextAction label="‹ Newer" disabled={page === 0} onPress={() => setPage(page - 1)} />
          <Text variant="meta" color="inkFaint">Page {page + 1} of {pages}</Text>
          <TextAction label="Older ›" disabled={page + 1 >= pages} onPress={() => setPage(page + 1)} />
        </View>
      )}
    </View>
  );
}

const Empty = () => <Text variant="small" color="inkFaint">No stories here in the last month.</Text>;

// ——— Punjab ———

const COTTON = require("../../assets/flowers/cotton.png");
/** Wheat and mustard, for the page's band, rules and headings. */
const WHEAT = {
  light: { wash: "#F7EDD6", line: "#E4CF9F", tint: "#C98A1B", ink: "#7F4F08" },
  dark: { wash: "#2A2215", line: "#4B3C20", tint: "#C98A1B", ink: "#E9B75C" },
};

type PunjabFilter = (typeof PUNJAB_TOPICS)[number]["key"] | "india" | "all";

export function PunjabDesk({ edition }: { edition: Edition }) {
  const { colors, dark } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const wide = width >= WIDE;
  const wheat = dark ? WHEAT.dark : WHEAT.light;
  const [filter, setFilter] = useState<PunjabFilter | null>(null);
  const pieces = deskPieces([edition, ...useEarlierEditions(edition.date, ISSUES)]);
  const punjab = pieces.filter((p) => p.desk === "punjab");
  const india = pieces.filter((p) => p.desk === "india");
  const topicOf = (p: DeskPiece) => punjabTopicOf(p.kicker, p.headline, p.about.body);
  const all = groupBy(punjab, topicOf);
  const titleOf = (key: PunjabFilter) => (key === "all" ? "All Punjab news" : key === "india" ? "Elsewhere in India" : PUNJAB_TOPICS.find((t) => t.key === key)!.label);

  // The lead is the newest story with a picture; the newest of the rest run beside it, and the subjects take what's left.
  const used = new Set<string>();
  const { lead, rest } = leadFirst(punjab, used);
  newestPictures(rest.slice(0, 6), used);
  const newest = rest.slice(0, 6);
  const bySubject = groupBy(rest.slice(6), topicOf);
  const subjects = PUNJAB_TOPICS.filter((t) => bySubject.get(t.key)?.length).map((t) => ({ ...t, ...leadFirst(bySubject.get(t.key)!, used) }));
  // Subjects opening on a picture run first, so the columns beside each other match.
  const opens = (s: (typeof subjects)[number]) => Number(!(s.lead && pictureOf(s.lead)));
  subjects.sort((a, b) => opens(a) - opens(b));
  const perRow = wide ? 3 : narrow ? 1 : 2;
  const rows = Array.from({ length: Math.ceil(subjects.length / perRow) }, (_, r) => subjects.slice(r * perRow, r * perRow + perRow));

  const chip = (key: PunjabFilter | null, label: string) => {
    const on = filter === key;
    return (
      <Pressable key={label} onPress={() => setFilter(key)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ borderWidth: 1, borderColor: on ? wheat.ink : wheat.line, backgroundColor: on ? wheat.ink : "transparent", borderRadius: 999, paddingHorizontal: 12, paddingVertical: narrow ? 7 : 5 }}>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12.5, lineHeight: 17, color: on ? wheat.wash : wheat.ink }}>{label}</Text>
      </Pressable>
    );
  };

  const heading = (title: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`All stories: ${title}`} style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", borderTopWidth: 3, borderTopColor: wheat.tint, paddingTop: 7, paddingBottom: 4 }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 18, lineHeight: 23, color: wheat.ink }}>{title}</Text>
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, color: wheat.ink }}>All ›</Text>
    </Pressable>
  );

  return (
    <View style={{ gap: narrow ? SPACE.xl : SPACE.xxl }}>
      <View style={{ backgroundColor: wheat.wash, borderColor: wheat.line, borderWidth: 1, borderRadius: 10, overflow: "hidden", padding: narrow ? SPACE.lg : SPACE.xxl, gap: SPACE.lg }}>
        <Image source={COTTON} style={narrow ? { position: "absolute", right: 0, top: 8, width: 84, height: 126 } : { position: "absolute", right: 36, top: 14, width: 124, height: 188 }} contentFit="contain" accessibilityElementsHidden importantForAccessibility="no" />
        <View style={{ gap: 2, paddingRight: narrow ? 80 : 180 }}>
          <Text style={{ fontFamily: FONT.gurmukhiBold, fontSize: narrow ? 42 : 66, lineHeight: narrow ? 60 : 92, color: wheat.ink }} accessibilityElementsHidden importantForAccessibility="no">ਪੰਜਾਬ</Text>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.display, fontSize: narrow ? 23 : 30, lineHeight: narrow ? 29 : 37, color: colors.ink }}>Punjab: news from home</Text>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, paddingRight: narrow ? 0 : 180 }}>
          {chip(null, "Front")}
          {PUNJAB_TOPICS.filter((t) => all.get(t.key)?.length).map((t) => chip(t.key, t.label))}
          {punjab.length > 0 && chip("all", `All ${punjab.length}`)}
        </View>
      </View>

      {filter ? (
        <FullList key={filter} title={titleOf(filter)} pieces={filter === "all" ? punjab : filter === "india" ? india : (all.get(filter) ?? [])} narrow={narrow} tint={wheat.tint} back="Punjab front" onBack={() => setFilter(null)} />
      ) : !lead ? (
        <Empty />
      ) : (
        <>
          <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? SPACE.xxxl : SPACE.xl }}>
            <View style={wide ? { flex: 2, minWidth: 0 } : undefined}>
              <PieceLink piece={lead} style={{ gap: 9 }}>
                {(hovered) => (
                  <>
                    {pictureOf(lead) ? <FrontPicture image={pictureOf(lead)!} aspect={narrow ? 1.6 : 2} /> : null}
                    <PieceKicker piece={lead} />
                    <PieceHeadline piece={lead} size={narrow ? 25 : 38} hovered={hovered} lines={4} />
                    <PieceText piece={lead} lines={3} size={narrow ? 16 : 18} />
                    <PieceMeta piece={lead} />
                  </>
                )}
              </PieceLink>
            </View>
            {newest.length > 0 && (
              <View style={[{ gap: SPACE.md }, wide ? { flex: 1, minWidth: 0 } : null]}>
                {heading("Newest from Punjab", () => setFilter("all"))}
                <Ruled items={newest} render={(p) => <DiasporaItem piece={p} />} />
              </View>
            )}
          </View>

          {rows.map((row, r) => (
            <View key={r} style={{ flexDirection: narrow ? "column" : "row", gap: SPACE.xxl }}>
              {row.map((s) => (
                <View key={s.key} style={[{ gap: SPACE.md }, narrow ? null : { flex: 1, minWidth: 0 }]}>
                  {heading(s.label, () => setFilter(s.key))}
                  {s.lead && (
                    <PieceLink piece={s.lead} style={{ gap: 6 }}>
                      {(hovered) => (
                        <>
                          {pictureOf(s.lead!) ? <FrontPicture image={pictureOf(s.lead!)!} aspect={1.9} /> : null}
                          <PieceHeadline piece={s.lead!} size={19} hovered={hovered} lines={4} />
                          {pictureOf(s.lead!) ? null : <PieceText piece={s.lead!} lines={3} size={14.5} />}
                          <PieceMeta piece={s.lead!} />
                        </>
                      )}
                    </PieceLink>
                  )}
                  {s.rest.length > 0 && (
                    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md }}>
                      <Ruled items={s.rest.slice(0, 3)} render={(p) => <TextItem piece={p} />} />
                    </View>
                  )}
                </View>
              ))}
              {narrow ? null : Array.from({ length: perRow - row.length }, (_, n) => <View key={`pad-${n}`} style={{ flex: 1 }} />)}
            </View>
          ))}

          {india.length > 0 && (
            <View style={{ gap: SPACE.md, backgroundColor: colors.sunken, borderRadius: 10, padding: narrow ? SPACE.lg : SPACE.xl }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: SPACE.md }}>
                <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: 17, color: colors.ink }}>Elsewhere in India</Text>
                <TextAction label={`All ${india.length} ›`} accessibilityLabel="All stories from elsewhere in India" onPress={() => setFilter("india")} />
              </View>
              <Strip items={india.slice(0, wide ? 4 : narrow ? 3 : 2)} narrow={narrow} />
            </View>
          )}
        </>
      )}
      <MostDiscussed />
    </View>
  );
}

/** Headlines side by side, or stacked on a phone. */
function Strip({ items, narrow }: { items: DeskPiece[]; narrow: boolean }) {
  if (narrow || items.length < 2) return <Ruled items={items} render={(p) => <TextItem piece={p} kicker />} />;
  return <Columns gap={18}>{items.map((p) => <TextItem key={pieceKey(p)} piece={p} kicker />)}</Columns>;
}

// ——— Diaspora ———

const MAP = require("../../assets/diaspora-map.svg");
/** The map's edges in longitude and latitude, as drawn by scripts/draw-diaspora-map.ts. */
const EDGE = { west: -130, east: 160, south: -44, north: 66 };
const MAP_ASPECT = (EDGE.east - EDGE.west) / (EDGE.north - EDGE.south);
const onMap = (lng: number, lat: number) => ({ left: `${((lng - EDGE.west) / (EDGE.east - EDGE.west)) * 100}%`, top: `${((EDGE.north - lat) / (EDGE.north - EDGE.south)) * 100}%` }) as const;
/** Navy for the band, in light and dark alike, and marigold for what's on the map. */
const NAVY = { band: "#142C49", ink: "#FFFFFF", soft: "#C3D1E2", marigold: "#F0B453", onMarigold: "#142C49" };

/** Where each region's count sits, and which side of it the name goes. */
const PINS: Record<DiasporaRegion, { lng: number; lat: number; name: string; side: "left" | "right" }> = {
  us: { lng: -92, lat: 35, name: "United States", side: "right" },
  canada: { lng: -106, lat: 57, name: "Canada", side: "right" },
  uk: { lng: -4, lat: 55, name: "UK", side: "left" },
  anz: { lng: 134, lat: -26, name: "Australia & NZ", side: "left" },
  europe: { lng: 17, lat: 43, name: "Europe", side: "right" },
  asia: { lng: 102, lat: 14, name: "Asia", side: "right" },
  world: { lng: 30, lat: -12, name: "Elsewhere", side: "left" },
};

export function DiasporaDesk({ edition }: { edition: Edition }) {
  const { colors, dark } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const wide = width >= WIDE;
  const [region, setRegion] = useState<DiasporaRegion | null>(null);
  const pieces = deskPieces([edition, ...useEarlierEditions(edition.date, ISSUES)]).filter((p) => p.desk === "diaspora");
  const groups = groupBy(pieces, (p) => diasporaRegionOf(p.about) ?? "world");
  const used = new Set<string>();
  const countries = DIASPORA_REGIONS.filter((r) => groups.get(r.key)?.length).map((r) => ({ ...r, total: groups.get(r.key)!.length, ...leadFirst(groups.get(r.key)!, used) }));
  const tint = dark ? colors.accentInk : NAVY.band;
  const pick = (key: DiasporaRegion) => setRegion(region === key ? null : key);

  const map = (
    <View style={{ width: "100%", aspectRatio: MAP_ASPECT }}>
      <Image source={MAP} style={StyleSheet.absoluteFill} contentFit="fill" accessibilityLabel="A world map with lines from Punjab to where Sikhs have settled" />
      {countries.map((c) => {
        const pin = PINS[c.key];
        const on = region === c.key;
        const size = narrow ? 24 : 34;
        return (
          <Pressable key={c.key} onPress={() => pick(c.key)} hitSlop={narrow ? 6 : 8} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${c.label}, ${c.total} ${c.total === 1 ? "story" : "stories"}`} style={{ position: "absolute", ...onMap(pin.lng, pin.lat), width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: on ? NAVY.ink : NAVY.marigold }}>
            <Text style={{ fontFamily: FONT.sansBold, fontSize: narrow ? 11 : 15, lineHeight: narrow ? 14 : 18, color: NAVY.onMarigold }}>{c.total}</Text>
            {narrow ? null : (
              <View style={[{ position: "absolute", width: 130 }, pin.side === "right" ? { left: size + 7 } : { right: size + 7, alignItems: "flex-end" }]}>
                <Text numberOfLines={1} style={{ fontFamily: FONT.sansBold, fontSize: 14, lineHeight: 18, color: NAVY.ink }}>{pin.name}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );

  const title = (
    <View style={{ gap: SPACE.sm }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.display, fontSize: narrow ? 34 : 50, lineHeight: narrow ? 40 : 56, letterSpacing: -0.6, color: NAVY.ink }}>Diaspora</Text>
      <Text style={{ fontFamily: FONT.serif, fontSize: narrow ? 16 : 19, lineHeight: narrow ? 23 : 27, color: NAVY.soft }}>{narrow ? "The Sikh world, country by country. Tap a number to see its stories." : "The Sikh world, country by country. Choose a place on the map to see its stories."}</Text>
    </View>
  );

  const selected = region ? countries.find((c) => c.key === region) : undefined;
  return (
    <View style={{ gap: narrow ? SPACE.xl : SPACE.xxl }}>
      <View style={{ backgroundColor: NAVY.band, borderRadius: 10, overflow: "hidden", padding: narrow ? SPACE.lg : SPACE.xxl, flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "stretch", gap: SPACE.xl }}>
        <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>{title}</View>
        <View style={wide ? { flex: 2.6, minWidth: 0 } : undefined}>{map}</View>
      </View>

      {selected ? (
        <FullList key={selected.key} title={selected.label} pieces={groups.get(selected.key)!} narrow={narrow} tint={tint} back="All countries" onBack={() => setRegion(null)} />
      ) : countries.length === 0 ? (
        <Empty />
      ) : (
        <View>
          {countries.map((c, n) => (
            <CountryRow key={c.key} name={c.label} total={c.total} lead={c.lead} rest={c.rest} first={n === 0} tint={tint} narrow={narrow} wide={wide} onAll={() => setRegion(c.key)} />
          ))}
        </View>
      )}
      <MostDiscussed />
    </View>
  );
}

/** One country: its name down the side, its lead story beside its picture, and its other headlines. */
function CountryRow({ name, total, lead, rest, first, tint, narrow, wide, onAll }: { name: string; total: number; lead: DeskPiece | undefined; rest: DeskPiece[]; first: boolean; tint: string; narrow: boolean; wide: boolean; onAll: () => void }) {
  const { colors } = useTheme();
  const image = lead ? pictureOf(lead) : null;
  const label: ReactNode = (
    <View style={{ width: wide ? 190 : undefined, flexDirection: wide ? "column" : "row", alignItems: wide ? "flex-start" : "baseline", justifyContent: wide ? "flex-start" : "space-between", gap: SPACE.sm }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.display, fontSize: narrow ? 22 : 27, lineHeight: narrow ? 28 : 32, color: tint, flexShrink: 1 }}>{name}</Text>
      <TextAction label={total === 1 ? "1 story ›" : `All ${total} stories ›`} accessibilityLabel={`All stories from ${name}`} onPress={onAll} />
    </View>
  );
  return (
    <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? SPACE.xxl : SPACE.md, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line, paddingTop: first ? 0 : SPACE.xl, paddingBottom: SPACE.xl }}>
      {label}
      {lead && (
        <View style={wide ? { flex: 1.7, minWidth: 0 } : undefined}>
          <PieceLink piece={lead} style={{ flexDirection: narrow ? "column" : "row", gap: narrow ? SPACE.sm : SPACE.lg, alignItems: narrow ? "stretch" : "flex-start" }}>
            {(hovered) => (
              <>
                {image ? narrow ? <FrontPicture image={image} aspect={1.9} /> : <Thumb image={image} width={wide ? 250 : 220} aspect={1.5} /> : null}
                <View style={{ flex: narrow ? undefined : 1, minWidth: 0, gap: 5 }}>
                  <PieceKicker piece={lead} />
                  <PieceHeadline piece={lead} size={narrow ? 20 : 22} hovered={hovered} lines={4} />
                  <PieceText piece={lead} lines={3} size={15} />
                  <PieceMeta piece={lead} />
                </View>
              </>
            )}
          </PieceLink>
        </View>
      )}
      {rest.length > 0 ? (
        <View style={wide ? { flex: 1, minWidth: 0 } : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md }}>
          <Ruled items={rest.slice(0, 3)} render={(p) => <TextItem piece={p} />} />
        </View>
      ) : wide ? (
        <View style={{ flex: 1 }} />
      ) : null}
    </View>
  );
}
