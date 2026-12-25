import { Image } from "expo-image";
import { Link, router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Image as RNImage, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import type { CalendarEvent, DatedHistoryEvent } from "@/lib/api";
import { useCalendar, useHistoryAround, useHukamnama } from "@/lib/api";
import { calendarArt } from "@/lib/calendar-art";
import { calendarNote } from "@/lib/calendar-notes";
import { shortDate, useArticle, WHY_DATES_DIFFER } from "@/lib/history";
import { englishOf, openingLines } from "@/lib/shabad";
import type { Verse } from "@ask-sikhi/core";
import { OBSERVED_AS } from "@ask-sikhi/core/calendar";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE, WIDE } from "@/theme/tokens";
import { SectionHead } from "./Magazine";
import { HukamnamaStrip } from "./Phone";
import { Text } from "./Text";

/**
 * The front page's back page. Every card shares one shell (rounded, a soft
 * shadow, a top panel the same height, words beneath), but each kind has its
 * own top: the Hukamnama's line set large on saffron, a classical painting for
 * each coming day with its countdown, and the year set large for history.
 */

/** A history event opens its Wikipedia article, as on the History page. */
const articleHref = (title: string) => ({ pathname: "/article" as const, params: { title } });

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
/** Sized by its content, for stacked layouts where a box must not stretch or collapse. */
const AUTO = { flexGrow: 0, flexShrink: 0, flexBasis: "auto" } as const;
const GLORY = require("../../assets/flowers/morning-glory.png");
const COTTON = require("../../assets/flowers/cotton.png");
const RIPPLES_LIGHT = require("../../assets/patterns/ripples-light.png");
const RIPPLES_DARK = require("../../assets/patterns/ripples-dark.png");

/** "Fri, Dec 18". */
function shortDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** The shared shell: a top panel, then the words. */
function Shell({ top, children, onPress, a11y, topHeight, more }: { top: ReactNode; children: ReactNode; onPress: () => void; a11y: string; topHeight: number; more?: { title: string; text: string; link: string } }) {
  const { colors } = useTheme();
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={a11y}
      accessibilityHint={more?.text}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.line }]}
    >
      <View style={[styles.top, { height: topHeight, backgroundColor: colors.sunken }]}>{top}</View>
      <View style={styles.body}>{children}</View>
      {/* On hover, the card turns over to a fuller account of the day. */}
      {more && hover ? (
        <View style={[styles.more, { backgroundColor: colors.bg }]}>
          <Text variant="title" style={{ fontSize: 15, lineHeight: 19 }} numberOfLines={3}>
            {more.title}
          </Text>
          <Text variant="small" style={{ fontSize: 13, lineHeight: 19, color: colors.ink }} numberOfLines={11}>
            {more.text}
          </Text>
          <View style={{ flex: 1 }} />
          <Text variant="meta" style={{ color: colors.accentInk }}>
            {more.link} ›
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function Label({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text variant="label" style={{ fontSize: 9.5, color: colors.accentInk }} numberOfLines={1}>
      {children}
    </Text>
  );
}

/** Today's Hukamnama as two boxes, one above the other: the Gurbani on saffron, then its meaning. */
/** The Punjabi meaning of a line: Prof. Sahib Singh's where BaniDB has it. */
function punjabiOf(v: Verse): string {
  for (const key of ["bdb", "ss", "ms", "ft"]) {
    const t = v.translations.find((x) => x.language === "pu" && x.key === key)?.text;
    if (t) return t;
  }
  return v.translations.find((x) => x.language === "pu")?.text ?? "";
}

/** Today's Hukamnama as a card like the others: the line on the ripples on top, its meaning beneath. */
function HukamnamaCard({ fill, topHeight }: { fill: boolean; topHeight: number }) {
  const { colors, dark } = useTheme();
  const [english, setEnglish] = useState(false);
  const { data } = useHukamnama();
  const shabad = data?.shabads[0];
  const first = shabad ? openingLines(shabad.verses, 1)[0] : undefined;
  const punjabi = first ? punjabiOf(first) : "";
  const showEnglish = english || !punjabi;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Read today's Hukamnama"
      onPress={() => router.push("/hukamnama")}
      onHoverIn={() => setEnglish(true)}
      onHoverOut={() => setEnglish(false)}
      style={[styles.card, fill ? { flex: 1 } : AUTO, { backgroundColor: colors.bg, borderColor: colors.line }]}
    >
      <View style={[styles.top, styles.center, { height: topHeight, paddingHorizontal: SPACE.lg, backgroundColor: colors.sunken }]}>
        {/* Soft ripples, like the water of the sarovar, with a morning glory and a cotton flower in the corners. */}
        <RNImage source={dark ? RIPPLES_DARK : RIPPLES_LIGHT} resizeMode="repeat" style={styles.pattern} accessible={false} />
        <Image source={GLORY} style={[styles.flower, { left: -2, bottom: -26, transform: [{ rotate: "-10deg" }] }]} contentFit="contain" accessible={false} />
        <Image source={COTTON} style={[styles.flower, { right: -2, bottom: -26, transform: [{ scaleX: -1 }, { rotate: "-10deg" }] }]} contentFit="contain" accessible={false} />
        <View style={[styles.tag, { backgroundColor: colors.bg }]}>
          <Text variant="label" style={{ fontSize: 9.5, color: colors.accentInk }}>
            Today&apos;s Hukamnama
          </Text>
        </View>
        <Text variant="gurmukhi" style={{ fontSize: 21, lineHeight: 36, textAlign: "center", color: colors.ink, marginTop: SPACE.lg, paddingHorizontal: 18 }} numberOfLines={3}>
          {first?.gurmukhi ?? "ਹੁਕਮਨਾਮਾ"}
        </Text>
      </View>
      {/* Its meaning beneath: Punjabi, and English on hover. */}
      <View style={[styles.body, !fill && AUTO]}>
        <Text variant="label" style={{ fontSize: 9.5, color: colors.inkSoft }}>
          {showEnglish ? "Meaning" : fill ? "ਅਰਥ · hover for English" : "ਅਰਥ · Meaning"}
        </Text>
        {showEnglish ? (
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: 15, lineHeight: 22, color: colors.ink }} numberOfLines={3}>
            {first ? englishOf(first) : "From Darbar Sahib, Amritsar."}
          </Text>
        ) : (
          <Text variant="gurmukhi" style={{ fontSize: 15, lineHeight: 24, color: colors.ink }} numberOfLines={3}>
            {punjabi}
          </Text>
        )}
        <View style={{ flex: 1 }} />
        <Text variant="meta" color="inkFaint" numberOfLines={1}>
          Darbar Sahib{shabad ? ` · Ang ${shabad.ang}` : ""}
          {shabad?.writer ? ` · ${shabad.writer.english}` : ""}
        </Text>
      </View>
    </Pressable>
  );
}

/** A coming day: its classical painting on top, the countdown large beneath. */
function DayCard({ event, today, topHeight, compact }: { event: CalendarEvent; today: string; topHeight: number; compact: boolean }) {
  const { colors } = useTheme();
  const days = daysBetween(today, event.date);
  const tone = event.major ? colors.accentInk : colors.ink;
  const top = (
    <>
      <Image source={calendarArt(event)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" accessible={false} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity: 0.12 }]} />
    </>
  );
  return (
    <Shell top={top} topHeight={topHeight} onPress={() => router.push("/calendar")} a11y={event.en} more={{ title: event.en, text: calendarNote(event), link: "Sikh calendar" }}>
      {days === 0 ? (
        <Text style={{ fontFamily: FONT.display, fontSize: compact ? 22 : 28, lineHeight: compact ? 28 : 34, color: tone }}>Today</Text>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5 }}>
          <Text style={{ fontFamily: FONT.display, fontSize: compact ? 26 : 34, lineHeight: compact ? 30 : 38, color: tone }}>{days}</Text>
          <Text variant="label" style={{ fontSize: 9, color: colors.inkSoft }}>
            {compact ? (days === 1 ? "day" : "days") : days === 1 ? "day to go" : "days to go"}
          </Text>
        </View>
      )}
      <Text variant="title" style={compact ? { fontSize: 13.5, lineHeight: 17 } : undefined} numberOfLines={4}>
        {event.en}
      </Text>
      <View style={{ flex: 1 }} />
      <Text variant="meta" color="inkFaint" numberOfLines={1}>
        {event.ns} · {shortDay(event.date)}
      </Text>
    </Shell>
  );
}

/** This week in history: the year set large on a cool wash, the event beneath. */
function HistoryCard({ event, today, topHeight }: { event: DatedHistoryEvent; today: string; topHeight: number }) {
  const { colors, dark } = useTheme();
  const { data } = useArticle(event.wiki);
  const image = data?.article.image ?? null;
  const opening = data?.article.sections.flatMap((x) => x.paragraphs).find((p) => p.trim().length > 80);
  const day = event.daysAway === 0 ? "Today" : shortDay(new Date(Date.parse(`${today}T12:00:00`) + event.daysAway * DAY).toISOString().slice(0, 10));
  const top = image ? (
    <>
      <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity: 0.12 }]} />
      <View style={[styles.tag, { backgroundColor: colors.bg }]}>
        <Text variant="label" style={{ fontSize: 9.5, color: colors.accentInk }}>
          This week in Sikh history
        </Text>
      </View>
    </>
  ) : (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: dark ? "#1E2633" : "#E4EBF4" }]}>
      <Text variant="label" style={{ fontSize: 9.5, color: colors.accentInk }}>
        This week in Sikh history
      </Text>
    </View>
  );
  return (
    <Shell
      top={top}
      topHeight={topHeight}
      onPress={() => router.push(articleHref(event.wiki))}
      a11y={event.title}
      more={{ title: event.title, text: opening ?? event.summary, link: "Read on Wikipedia" }}
    >
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5 }}>
        <Text style={{ fontFamily: FONT.display, fontSize: 34, lineHeight: 38, color: colors.accentInk }}>{event.date.slice(0, 4)}</Text>
        <Text variant="label" style={{ fontSize: 9, color: colors.inkSoft }}>
          {event.yearsAgo} years ago
        </Text>
      </View>
      <Text variant="title" numberOfLines={2}>
        {event.title}
      </Text>
      <Text variant="small" style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
        {event.summary}
      </Text>
      <View style={{ flex: 1 }} />
      <Text variant="meta" color="inkFaint" numberOfLines={2}>
        {event.observed ? `${day} (SGPC) · historical date ${shortDate(event.date)}` : day}
      </Text>
    </Shell>
  );
}

/** The band: the Hukamnama, the coming days and this week's history, side by side on a wide screen. */
export function SikhWeek({ today }: { today: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const compact = width < NARROW;
  const topHeight = compact ? 110 : 150;
  const { data: calendar } = useCalendar(today, 45);
  const { data: history } = useHistoryAround(today, 0, 6);
  const days = (calendar?.events ?? []).filter((e) => e.date >= today && (e.date === today || e.major || e.category === "sangrand")).slice(0, 3);
  // An event one of the day cards already shows isn't told twice.
  const shown = new Set(days.map((e) => e.id));
  const unseen = history?.events.find((e) => !shown.has(OBSERVED_AS[e.id] ?? ""));
  const past = unseen ?? history?.events[0];
  const gap = compact ? SPACE.sm : SPACE.md;
  if (compact)
    return (
      <View style={{ gap: SPACE.xl }}>
        <HukamnamaStrip />
        <PhoneDays days={days} past={unseen} today={today} />
      </View>
    );

  const hukam = <HukamnamaCard fill={wide} topHeight={topHeight} />;
  const dayCards = days.map((e) => (
    <View key={e.id} style={{ flex: 1 }}>
      <DayCard event={e} today={today} topHeight={topHeight} compact={compact} />
    </View>
  ));
  const hist = past ? <HistoryCard event={past} today={today} topHeight={topHeight} /> : null;

  return (
    <View style={[styles.band, { borderColor: colors.rule, backgroundColor: colors.bg }]}>
      <View style={styles.headRow}>
        <Text variant="label">Also today</Text>
        <View style={{ flexDirection: "row", gap: SPACE.lg }}>
          <More label="Hukamnama" href="/hukamnama" />
          <More label="Calendar" href="/calendar" />
          <More label="History" href="/history" />
        </View>
      </View>
      {wide ? (
        <View style={[styles.row, { gap }]}>
          <View style={{ flex: 1.35 }}>{hukam}</View>
          {dayCards}
          {hist && <View style={{ flex: 1.2 }}>{hist}</View>}
        </View>
      ) : (
        <View style={{ gap }}>
          {hukam}
          {dayCards.length > 0 && <View style={[styles.row, { gap }]}>{dayCards}</View>}
          {hist}
        </View>
      )}
      <Text variant="meta" color="inkFaint">
        Paintings of the coming days: classical Sikh art from Wikimedia Commons. Days follow the SGPC calendar.{" "}
        <Link href={WHY_DATES_DIFFER}>
          <Text variant="meta" color="accentInk">Why dates differ ›</Text>
        </Link>
      </Text>
    </View>
  );
}

/** The same on a phone, under the Hukamnama: the coming days and this week's history as rows. */
function PhoneDays({ days, past, today }: { days: CalendarEvent[]; past?: DatedHistoryEvent; today: string }) {
  const { colors } = useTheme();
  const { data } = useArticle(past?.wiki ?? "");
  if (!days.length && !past) return null;
  const away = (date: string) => {
    const d = daysBetween(today, date);
    return d === 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`;
  };
  const row = (key: string, n: number, label: string, title: string, meta: string, image: string | null, href: Href, top?: boolean) => (
    <Link key={key} href={href} asChild>
      <Pressable accessibilityRole="link" style={StyleSheet.flatten([{ flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start", paddingVertical: SPACE.lg }, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }])}>
        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, lineHeight: 17, color: colors.accentInk }}>{label}</Text>
          <Text level={3} style={{ fontFamily: FONT.headline, fontSize: 17, lineHeight: 21, color: colors.ink }}>{title}</Text>
          <Text variant="meta" color="inkFaint" style={{ fontSize: 12, lineHeight: 16 }}>{meta}</Text>
        </View>
        {image ? <Image source={image} style={{ width: 104, height: 78, backgroundColor: colors.sunken }} contentFit="cover" contentPosition={top ? "top" : "center"} accessible={false} /> : null}
      </Pressable>
    </Link>
  );
  return (
    <View>
      <SectionHead title="The Sikh Calendar" link={{ label: "See all ›", href: "/calendar" as Href }} />
      {days.map((e, n) => row(e.id, n, away(e.date), e.en, `${shortDay(e.date)}  ·  ${e.ns}`, days.findIndex((d) => calendarArt(d) === calendarArt(e)) === n ? calendarArt(e) : null, "/calendar" as Href, true))}
      {past ? row(past.id, days.length, "This week in Sikh history", past.title, `${past.date.slice(0, 4)}  ·  ${past.yearsAgo} years ago`, data?.article.image ?? null, articleHref(past.wiki)) : null}
      <Text variant="meta" color="inkFaint">
        Paintings: classical Sikh art from Wikimedia Commons.{" "}
        <Link href={WHY_DATES_DIFFER}>
          <Text variant="meta" color="accentInk">Why dates differ ›</Text>
        </Link>
      </Text>
    </View>
  );
}

function More({ label, href }: { label: string; href: Href }) {
  return (
    <Pressable hitSlop={8} accessibilityRole="link" onPress={() => router.push(href)}>
      <Text variant="meta" color="accentInk">
        {label} ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  band: { borderTopWidth: 2, paddingTop: SPACE.lg, gap: SPACE.md },
  headRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: SPACE.md },
  row: { flexDirection: "row", alignItems: "stretch" },
  card: { flex: 1, borderRadius: 2, padding: 0, borderWidth: StyleSheet.hairlineWidth },
  top: { width: "100%", borderRadius: 0, overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center" },
  more: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 2, padding: SPACE.md, gap: SPACE.sm },
  flower: { position: "absolute", width: 56, height: 84 },
  pattern: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  tag: { position: "absolute", top: SPACE.sm, left: SPACE.sm, borderRadius: 2, paddingHorizontal: 7, paddingVertical: 3 },
  body: { flex: 1, padding: SPACE.sm, paddingTop: SPACE.md, gap: 4 },
});
