import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Link, router, type Href } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from "react";
import { Linking, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { articleHref } from "@/components/Magazine";
import { Text } from "@/components/Text";
import { TextAction } from "@/components/Discussions";
import type { CalendarEvent } from "@/lib/api";
import { calendarArt, calendarArtPosition } from "@/lib/calendar-art";
import { calendarNote, shortName } from "@/lib/calendar-notes";
import {
  addDays,
  CALENDAR_SYSTEMS,
  dayContents,
  dayMonth,
  eventOf,
  ERAS,
  eraOf,
  feedUrl,
  figureGroups,
  historyIcs,
  historyOnDay,
  jantriIcs,
  jantriRange,
  longDay,
  METHOD,
  monthGrid,
  nanakshahiDate,
  observanceIcs,
  observancesBetween,
  observedOn,
  openGoogle,
  parseDate,
  saveIcs,
  singleIcs,
  subscribeUrl,
  toIcs,
  upcoming,
  useArchive,
} from "@/lib/calendar-explorer";
import { WHY_DATES_DIFFER } from "@/lib/history";
import { external } from "@/lib/external";
import { nextOccurrence, useSavedDates } from "@/lib/saved-dates";
import { HISTORY_EVENTS, wikipediaUrl } from "@ask-sikhi/core/history";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

export type CalendarView = "month" | "year" | "agenda";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CORRECTIONS = "https://github.com/surgingssh-gif/Sikhi-Search-/issues/new";

const year = (d: string) => Number(d.slice(0, 4));
const hairline = StyleSheet.hairlineWidth;

/** A thin-ruled section heading in the paper's style. */
export function Head({ title, note, right }: { title: string; note?: string; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 2, borderTopColor: colors.rule, paddingTop: SPACE.sm, flexDirection: "row", alignItems: "flex-end", gap: SPACE.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label" accessibilityRole="header">
          {title}
        </Text>
        {note && <Text variant="meta" color="inkFaint">{note}</Text>}
      </View>
      {right}
    </View>
  );
}

function Rows({ children }: { children: ReactNode[] }) {
  const { colors } = useTheme();
  return (
    <View>
      {children.map((c, i) => (
        <View key={i} style={{ borderTopWidth: i ? hairline : 0, borderTopColor: colors.line, paddingVertical: SPACE.sm }}>
          {c}
        </View>
      ))}
    </View>
  );
}

function Ext({ label, url }: { label: string; url: string }) {
  return <Text variant="meta" color="accentInk" {...external(url)}>{label}</Text>;
}

// ——— The top of the page ———

const VIEWS: { key: CalendarView; label: string }[] = [{ key: "month", label: "Month" }, { key: "year", label: "Year" }, { key: "agenda", label: "List" }];

/** Moving to a month lands on today, on its first big day, or on the 1st. */
function landOn(y: number, m: number, today: string): string {
  const first = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  if (today.slice(0, 7) === first.slice(0, 7)) return today;
  return observancesBetween(first, `${first.slice(0, 8)}31`).find((e) => e.major)?.date ?? first;
}

function Arrow({ dir, label, onPress }: { dir: "back" | "forward"; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={10}>
      <Ionicons name={dir === "back" ? "chevron-back" : "chevron-forward"} size={22} color={colors.inkSoft} />
    </Pressable>
  );
}

export function Toolbar({ date, view, today, onDate, onView }: { date: string; view: CalendarView; today: string; onDate: (d: string) => void; onView: (v: CalendarView) => void }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < 760;
  const [y, m] = [year(date), Number(date.slice(5, 7))];
  const unit = view === "year" ? "year" : "month";
  const step = (n: number) => onDate(view === "year" ? landOn(y + n, m, today) : landOn(y, m + n, today));
  return (
    <View style={{ flexDirection: narrow ? "column" : "row", alignItems: narrow ? "stretch" : "center", gap: narrow ? SPACE.md : SPACE.xl, paddingTop: narrow ? 0 : 6, zIndex: 5 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flex: narrow ? undefined : 1 }}>
        <Arrow dir="back" label={`Previous ${unit}`} onPress={() => step(-1)} />
        <Text style={{ fontFamily: FONT.display, fontSize: width < 1000 ? 26 : 38, lineHeight: width < 1000 ? 32 : 46, letterSpacing: -0.4, color: colors.ink }} level={1} accessibilityLiveRegion="polite">
          {view === "year" ? y : `${MONTH_NAMES[m - 1]} ${y}`}
        </Text>
        <Arrow dir="forward" label={`Next ${unit}`} onPress={() => step(1)} />
        <Pressable onPress={() => onDate(today)} accessibilityRole="button" accessibilityLabel="Go to today" style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 3, paddingHorizontal: 13, height: 34, justifyContent: "center", marginLeft: narrow ? "auto" : 4 }}>
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 13.5, color: colors.ink }}>Today</Text>
        </Pressable>
      </View>
      <GoTo today={today} onDate={onDate} />
      <View style={{ flexDirection: "row", gap: 22 }} accessibilityRole="tablist">
        {VIEWS.map((v) => {
          const on = v.key === view;
          return (
            <Pressable key={v.key} onPress={() => onView(v.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={6} style={{ borderBottomWidth: 2, borderBottomColor: on ? colors.ink : "transparent", paddingBottom: 4 }}>
              <Text style={{ fontFamily: on ? FONT.sansBold : FONT.sansMedium, fontSize: 15, color: on ? colors.ink : colors.inkFaint }}>{v.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Type a date ("26 December 1704") or the name of a day or event, and pick it. */
function GoTo({ today, onDate }: { today: string; onDate: (d: string) => void }) {
  const { colors } = useTheme();
  const [q, setQ] = useState("");
  const parsed = parseDate(q);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 3 || parsed) return [];
    const { from, to } = jantriRange();
    const obs = observancesBetween(from, to)
      .filter((e) => e.category !== "sangrand" && (e.en.toLowerCase().includes(t) || e.pa.includes(q.trim())))
      // The next one first, then those already gone, latest first.
      .sort((a, b) => Number(b.date >= today) - Number(a.date >= today) || (a.date >= today ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)))
      .slice(0, 4)
      .map((e) => ({ key: `o${e.id}${e.date}`, label: e.en, sub: longDay(e.date), go: () => onDate(e.date) }));
    const hist = HISTORY_EVENTS.filter((e) => `${e.title} ${(e.people ?? []).join(" ")} ${(e.places ?? []).join(" ")}`.toLowerCase().includes(t))
      .slice(0, 4)
      .map((e) => ({ key: `h${e.id}`, label: e.title, sub: longDay(e.date), go: () => router.push(`/calendar/history/${e.id}` as Href) }));
    return [...obs, ...hist];
  }, [q, parsed, today, onDate]);
  return (
    <View style={{ minWidth: 240, zIndex: 5 }}>
      <TextInput
        value={q}
        onChangeText={setQ}
        onSubmitEditing={() => {
          if (parsed) {
            onDate(parsed);
            setQ("");
          } else hits[0]?.go();
        }}
        placeholder="Find a date or a day"
        placeholderTextColor={colors.inkFaint}
        accessibilityLabel="Go to a date, such as 26 December 1704, or search for a day or event"
        style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.ink, borderWidth: 1, borderColor: colors.line, borderRadius: 3, backgroundColor: colors.bg, paddingHorizontal: 12, height: 38 }}
      />
      {(parsed || hits.length > 0) && (
        <View style={{ position: Platform.OS === "web" ? "absolute" : "relative", top: Platform.OS === "web" ? 42 : 0, left: 0, right: 0, backgroundColor: colors.bg, borderWidth: hairline, borderColor: colors.line, paddingHorizontal: SPACE.sm }}>
          {parsed ? (
            <Pressable onPress={() => { onDate(parsed); setQ(""); }} accessibilityRole="button" style={{ paddingVertical: SPACE.sm }}>
              <Text variant="small">Go to {longDay(parsed)}</Text>
            </Pressable>
          ) : (
            hits.map((h) => (
              <Pressable key={h.key} onPress={() => { h.go(); setQ(""); }} accessibilityRole="button" style={{ paddingVertical: 6 }}>
                <Text variant="small" numberOfLines={1}>{h.label}</Text>
                <Text variant="meta" color="inkFaint">{h.sub}</Text>
              </Pressable>
            ))
          )}
        </View>
      )}
    </View>
  );
}

// ——— The month ———

/** Observances by day, the big ones first. */
function byDay(from: string, to: string): Map<string, CalendarEvent[]> {
  const days = new Map<string, CalendarEvent[]>();
  for (const e of observancesBetween(from, to)) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  for (const list of days.values()) list.sort((a, b) => Number(b.major) - Number(a.major) || Number(a.category === "sangrand") - Number(b.category === "sangrand"));
  return days;
}

/** Whether the SGPC calendar marks an event this year with an observance of its own, which stands for it on the calendar. */
const markedElsewhere = (eventId: string, d: string) => observedOn(eventId, d) !== null;

/** When an observance's event happened, where that isn't the day the SGPC marks it. */
function historicalDate(e: CalendarEvent): string | null {
  const event = HISTORY_EVENTS.find((h) => h.id === eventOf(e.id));
  return event && event.date.slice(5) !== e.date.slice(5) ? event.date : null;
}

/** The historical date beside an observance, or the SGPC's day beside a historical one, and why they differ. */
function OtherDate({ children }: { children: string }) {
  return (
    <Text variant="small" color="inkSoft">
      {children}{" "}
      <Link href={WHY_DATES_DIFFER}>
        <Text variant="small" color="accentInk">Why dates differ ›</Text>
      </Link>
    </Text>
  );
}

function dayLabel(d: string, events: CalendarEvent[]): string {
  const ns = nanakshahiDate(d);
  return [longDay(d), ns ? `${ns.label} Nanakshahi` : null, ...events.map((e) => e.en), ...historyOnDay(d).filter((h) => !markedElsewhere(h.id, d)).map((h) => `${h.date.slice(0, 4)}: ${h.title}`)].filter(Boolean).join(". ");
}

/** The big calendar: a box for each day, with its painting on the major ones. */
export function MonthGrid({ date, today, onSelect }: { date: string; today: string; onSelect: (d: string) => void }) {
  const { colors, dark } = useTheme();
  const tight = useWindowDimensions().width < 1000;
  const [y, m] = [year(date), Number(date.slice(5, 7))];
  const weeks = monthGrid(y, m);
  const days = byDay(weeks[0]![0]!, weeks.at(-1)!.at(-1)!);
  const gap = tight ? 6 : 8;
  const words = { fontFamily: FONT.sansMedium, fontSize: tight ? 11.5 : 14, lineHeight: tight ? 15 : 18.5 };
  return (
    <View accessibilityLabel={`${MONTH_NAMES[m - 1]} ${y}`} style={{ gap }}>
      <View style={{ flexDirection: "row", gap }}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={{ flex: 1, fontFamily: FONT.sansBold, fontSize: tight ? 11.5 : 13, color: colors.inkFaint }}>{w}</Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={{ flexDirection: "row", gap }}>
          {week.map((d) => {
            const inMonth = Number(d.slice(5, 7)) === m;
            const events = days.get(d) ?? [];
            const hist = historyOnDay(d).filter((h) => !markedElsewhere(h.id, d));
            const big = inMonth ? events.find((e) => e.major) : undefined;
            const isToday = d === today;
            const names = [...events.map((e) => shortName(e)), ...hist.map((h) => `${h.date.slice(0, 4)}: ${h.title}`)];
            const more = names.length - 1;
            const ink = big ? "#FFFFFF" : isToday ? colors.accentInk : colors.ink;
            return (
              <Pressable key={d} onPress={() => onSelect(d)} accessibilityRole="button" accessibilityLabel={dayLabel(d, events)} accessibilityState={{ selected: d === date }} style={{ flex: 1 }}>
                {({ hovered }: { hovered?: boolean }) => (
                  <View
                    style={{
                      minHeight: tight ? 112 : 130,
                      flex: 1,
                      borderRadius: 3,
                      overflow: "hidden",
                      borderWidth: 1,
                      borderColor: big ? "transparent" : hovered ? colors.inkFaint : colors.line,
                      backgroundColor: big ? "#20201E" : !inMonth ? "transparent" : dark ? colors.sunken : "#FFFFFF",
                      opacity: inMonth ? 1 : 0.45,
                      padding: tight ? 7 : 10,
                      gap: 5,
                      boxShadow: d === date ? `0 0 0 2px ${colors.bg}, 0 0 0 4px ${colors.accent}` : undefined,
                    }}
                  >
                    {big ? (
                      <>
                        <Image source={calendarArt(big)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={calendarArtPosition(big)} accessible={false} />
                        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(20,20,18,0.14)" }, SHADE]} />
                      </>
                    ) : null}
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={[{ fontFamily: FONT.display, fontSize: tight ? 17 : 21, lineHeight: tight ? 22 : 26, color: ink }, big && LIFT]}>{Number(d.slice(8))}</Text>
                      {isToday ? <Text style={{ fontFamily: FONT.sansBold, fontSize: tight ? 10.5 : 12, color: ink }}>Today</Text> : null}
                    </View>
                    {big ? <View style={{ flex: 1 }} /> : null}
                    {names.length ? (
                      <Text numberOfLines={big ? 4 : 5} style={[words, big ? { fontFamily: FONT.sansBold, color: "#FFFFFF" } : { color: colors.inkSoft }, big && LIFT]}>{names[0]}</Text>
                    ) : null}
                    {more > 0 ? <Text style={[words, { fontFamily: FONT.sansBold, color: big ? "#FFFFFF" : colors.accentInk }, big && LIFT]}>+{more} more</Text> : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Darkens the foot of a painting so the name over it can be read. */
const SHADE = (Platform.OS === "web" ? { backgroundColor: "transparent", backgroundImage: "linear-gradient(rgba(20,20,18,0.22), rgba(20,20,18,0.08) 30%, rgba(20,20,18,0.86))" } : { backgroundColor: "rgba(20,20,18,0.5)" }) as object;
const LIFT = { textShadowColor: "rgba(0,0,0,0.55)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 };

/** A small month: the big days on a wash of blue, a dot under the others. Used on phones and in the year. */
export function SmallMonth({ y, m, date, today, onSelect, cell }: { y: number; m: number; date: string; today: string; onSelect: (d: string) => void; cell: number }) {
  const { colors } = useTheme();
  const weeks = monthGrid(y, m);
  const days = byDay(weeks[0]![0]!, weeks.at(-1)!.at(-1)!);
  const roomy = cell >= 40;
  return (
    <View style={{ gap: roomy ? 4 : 2 }}>
      <View style={{ flexDirection: "row" }}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={{ flex: 1, textAlign: "center", fontFamily: FONT.sansBold, fontSize: roomy ? 12 : 10.5, color: colors.inkFaint }}>{w[0]}</Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={{ flexDirection: "row", gap: roomy ? 4 : 2 }}>
          {week.map((d) => {
            if (Number(d.slice(5, 7)) !== m) return <View key={d} style={{ flex: 1, height: cell }} />;
            const events = days.get(d) ?? [];
            const big = events.some((e) => e.major);
            const on = d === (roomy ? date : today);
            const marked = events.length > 0 || historyOnDay(d).some((h) => !markedElsewhere(h.id, d));
            const ink = on ? colors.onAccent : big || d === today ? colors.accentInk : colors.ink;
            return (
              <Pressable key={d} onPress={() => onSelect(d)} accessibilityRole="button" accessibilityLabel={dayLabel(d, events)} accessibilityState={{ selected: d === date }} style={{ flex: 1, height: cell, borderRadius: 3, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: on ? colors.accent : big ? colors.accentWash : "transparent" }}>
                <Text style={{ fontFamily: on || big || d === today ? FONT.sansBold : FONT.sansMedium, fontSize: roomy ? 15 : 13, lineHeight: roomy ? 19 : 16, color: ink }}>{Number(d.slice(8))}</Text>
                <View style={{ width: 4, height: 4, borderRadius: 4, backgroundColor: marked ? (on ? colors.onAccent : big ? colors.accent : colors.inkFaint) : "transparent" }} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function YearView({ date, today, onSelect }: { date: string; today: string; onSelect: (d: string) => void }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const cols = width < 560 ? 1 : width < 900 ? 2 : width < 1100 ? 3 : 4;
  const y = year(date);
  return (
    <View style={{ gap: SPACE.lg }}>
      <Key />
      <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -18 }}>
        {MONTH_NAMES.map((name, i) => (
          <View key={name} style={{ width: `${100 / cols}%`, padding: 18, gap: 10 }}>
            <Pressable onPress={() => onSelect(landOn(y, i + 1, today))} accessibilityRole="button" accessibilityLabel={`Open ${name} ${y}`}>
              <Text style={{ fontFamily: FONT.display, fontSize: 20, lineHeight: 26, color: colors.ink }}>{name}</Text>
            </Pressable>
            <SmallMonth y={y} m={i + 1} date={date} today={today} onSelect={onSelect} cell={34} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** What the marks on a small month mean. */
export function Key() {
  const { colors } = useTheme();
  const item = (mark: ReactNode, label: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {mark}
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.inkSoft }}>{label}</Text>
    </View>
  );
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.lg }}>
      {item(<View style={{ width: 15, height: 15, borderRadius: 3, backgroundColor: colors.accentWash, borderWidth: 1, borderColor: colors.line }} />, "Gurpurabs and major days")}
      {item(<View style={{ width: 5, height: 5, borderRadius: 5, backgroundColor: colors.inkFaint }} />, "Other days and history")}
    </View>
  );
}

const awayLabel = (d: string, today: string) => {
  const n = Math.round((Date.parse(d) - Date.parse(today)) / 86_400_000);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${n} days` : n > -45 ? `${-n} days ago` : null;
};

/** The days as a list: the date, the day, and its painting when it is a major one. */
export function DayList({ from, days, today, title, onSelect }: { from: string; days: number; today: string; /** Heads the first month instead of its name; empty when the page already says it. */ title?: string; onSelect: (d: string) => void }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < 760;
  const to = addDays(from, days);
  const events = observancesBetween(from, to).filter((e) => e.category !== "sangrand").sort((a, b) => a.date.localeCompare(b.date) || Number(b.major) - Number(a.major));
  if (!events.length) return <OutsideJantri date={from} />;
  return (
    <View>
      {events.map((e, i) => {
        const newMonth = i === 0 || events[i - 1]!.date.slice(0, 7) !== e.date.slice(0, 7);
        const away = awayLabel(e.date, today);
        return (
          <View key={e.id + e.date}>
            {newMonth && (i || e.date.slice(0, 7) !== from.slice(0, 7) || title !== "") ? (
              <Text accessibilityRole="header" style={{ fontFamily: FONT.display, fontSize: narrow ? 20 : 24, lineHeight: 30, color: colors.ink, marginTop: i ? 28 : 0, marginBottom: 4 }}>
                {!i && title ? title : `${MONTH_NAMES[Number(e.date.slice(5, 7)) - 1]} ${e.date.slice(0, 4)}`}
              </Text>
            ) : null}
            <Pressable onPress={() => onSelect(e.date)} accessibilityRole="button" accessibilityLabel={`${longDay(e.date)}. ${e.en}`} style={{ flexDirection: "row", gap: narrow ? 14 : 24, paddingVertical: 18, borderTopWidth: newMonth ? 0 : 1, borderTopColor: colors.line }}>
              <View style={{ width: narrow ? 40 : 60, alignItems: "center" }}>
                <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, color: colors.inkFaint }}>{WEEKDAYS[new Date(`${e.date}T12:00:00Z`).getUTCDay()]}</Text>
                <Text style={{ fontFamily: FONT.display, fontSize: narrow ? 26 : 34, lineHeight: narrow ? 32 : 42, color: e.major ? colors.accentInk : colors.ink }}>{Number(e.date.slice(8))}</Text>
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ fontFamily: FONT.headline, fontSize: e.major ? (narrow ? 18 : 22) : narrow ? 16.5 : 19, lineHeight: e.major ? (narrow ? 23 : 28) : narrow ? 22 : 25, color: colors.ink }}>{e.en}</Text>
                {e.major ? <Text style={{ fontFamily: FONT.sans, fontSize: narrow ? 14 : 16, lineHeight: narrow ? 21 : 24, color: colors.inkSoft }}>{calendarNote(e)}</Text> : null}
                <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13.5, color: colors.inkFaint }}>
                  {away ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 13.5, color: colors.accentInk }}>{away} · </Text> : null}
                  {e.ns}
                </Text>
              </View>
              {e.major ? <Image source={calendarArt(e)} style={{ width: narrow ? 84 : 200, height: narrow ? 96 : 128, borderRadius: 3, backgroundColor: colors.sunken }} contentFit="cover" contentPosition={calendarArtPosition(e)} accessible={false} /> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** Said plainly when the SGPC hasn't printed a Jantri for the dates shown. */
export function OutsideJantri({ date }: { date: string }) {
  const { from, to } = jantriRange();
  return (
    <Text variant="small" color="inkSoft">
      {date > to || date < from
        ? `Sikhe has the SGPC's calendar from ${longDay(from, false)} to ${longDay(to, false)}. Dates outside that are left out, not guessed.`
        : `Nothing more is marked before ${longDay(to, false)}, when the SGPC's printed calendar ends.`}
    </Text>
  );
}

// ——— The chosen day ———

function LinkText({ label, icon, onPress }: { label: string; icon: ComponentProps<typeof Ionicons>["name"]; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons name={icon} size={15} color={colors.accentInk} />
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 13.5, color: colors.accentInk }}>{label}</Text>
    </Pressable>
  );
}

function SaveActions({ event }: { event: CalendarEvent }) {
  const { isSaved, toggle } = useSavedDates();
  const key = `obs:${event.id}:${event.date}`;
  const saved = isSaved(key);
  const ics = observanceIcs(event);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20, rowGap: 10, marginTop: 4 }}>
      <LinkText icon={saved ? "bookmark" : "bookmark-outline"} label={saved ? "Saved" : "Save"} onPress={() => toggle({ key, title: event.en, date: event.date, kind: "observance" })} />
      <LinkText icon="calendar-outline" label="Add to Google Calendar" onPress={() => openGoogle({ date: ics.date, title: ics.title, description: ics.description })} />
      <LinkText icon="download-outline" label="Add to Apple or Outlook" onPress={() => saveIcs(`${ics.uid}.ics`, singleIcs(ics))} />
    </View>
  );
}

/** Everything on the chosen day, in one box under the calendar. */
export function DayPanel({ date, today, onDate }: { date: string; today: string; onDate: (d: string) => void }) {
  const { colors, dark } = useTheme();
  const wide = useWindowDimensions().width >= 900;
  const { observances, history, ns } = dayContents(date);
  const events = [...observances].sort((a, b) => Number(b.major) - Number(a.major));
  const published = useArchive(date, date).entries.filter((e) => e.published === date && e.kind === "article" && e.slug).slice(0, 4);
  const next = events.length || history.length ? null : upcoming(date, 1)[0];
  const away = awayLabel(date, today);
  const label = (t: string) => <Text style={{ fontFamily: FONT.sansBold, fontSize: 13, color: colors.inkFaint }}>{t}</Text>;
  return (
    <View style={{ flexDirection: wide ? "row" : "column", borderWidth: 1, borderColor: colors.line, borderRadius: 3, backgroundColor: dark ? colors.sunken : "#FFFFFF", padding: wide ? 28 : 18, gap: wide ? 40 : 18 }}>
      <View style={{ width: wide ? 290 : undefined, gap: 4 }}>
        {away ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 13.5, color: colors.accentInk }}>{away}</Text> : null}
        <Text accessibilityRole="header" style={{ fontFamily: FONT.display, fontSize: wide ? 27 : 22, lineHeight: wide ? 34 : 28, color: colors.ink }}>{WEEKDAY_NAMES[new Date(`${date}T12:00:00Z`).getUTCDay()]}, {MONTH_NAMES[Number(date.slice(5, 7)) - 1]} {Number(date.slice(8))}</Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, color: colors.inkFaint }}>{year(date)}{ns ? ` · ${ns.label} Nanakshahi` : ""}</Text>
      </View>
      <View style={{ flex: wide ? 1 : undefined, gap: 22, borderLeftWidth: wide ? 1 : 0, borderTopWidth: wide ? 0 : 1, borderColor: colors.line, paddingLeft: wide ? 40 : 0, paddingTop: wide ? 0 : 18 }}>
        {events.map((e) => (
          <View key={e.id} style={{ flexDirection: "row", gap: 24 }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={{ fontFamily: FONT.headline, fontSize: e.major ? 23 : 20, lineHeight: e.major ? 29 : 26, color: colors.ink }}>{e.en}</Text>
              {e.category !== "sangrand" ? <Text style={{ fontFamily: FONT.gurmukhi, fontSize: 17, lineHeight: 28, color: colors.inkSoft }}>{e.pa}</Text> : null}
              <Text style={{ fontFamily: FONT.sans, fontSize: wide ? 16.5 : 15, lineHeight: wide ? 25 : 22.5, color: colors.inkSoft }}>{calendarNote(e)}</Text>
              {historicalDate(e) ? <OtherDate>{`Historical date: ${longDay(historicalDate(e)!, false)}. This is the SGPC calendar's day.`}</OtherDate> : null}
              <SaveActions event={e} />
            </View>
            {e.major && wide ? <Image source={calendarArt(e)} style={{ width: 210, height: 210, borderRadius: 3, backgroundColor: colors.sunken }} contentFit="cover" contentPosition={calendarArtPosition(e)} accessible={false} /> : null}
          </View>
        ))}
        {history.length ? (
          <View style={{ gap: 12 }}>
            {label("On this day in Sikh history")}
            {history.map((h) => (
              <View key={h.id} style={{ gap: 4 }}>
              <Link href={`/calendar/history/${h.id}` as Href} asChild>
                <Pressable accessibilityRole="link">
                  <View style={{ flexDirection: "row", gap: 18 }}>
                    <Text style={{ fontFamily: FONT.display, fontSize: 23, lineHeight: 28, color: colors.accentInk, width: 58 }}>{h.date.slice(0, 4)}</Text>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ fontFamily: FONT.headline, fontSize: 19, lineHeight: 25, color: colors.ink }}>{h.title}</Text>
                      <Text numberOfLines={3} style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 22.5, color: colors.inkSoft }}>{h.summary}</Text>
                    </View>
                  </View>
                </Pressable>
              </Link>
              {(observedOn(h.id, date) ?? date) !== date ? (
                <View style={{ paddingLeft: 76 }}>
                  <OtherDate>{`This is the historical date. The SGPC calendar marks it on ${longDay(observedOn(h.id, date)!)}.`}</OtherDate>
                </View>
              ) : null}
              </View>
            ))}
          </View>
        ) : null}
        {!events.length && !history.length ? (
          <View style={{ gap: 8 }}>
            {ns ? <Text style={{ fontFamily: FONT.sans, fontSize: 16, lineHeight: 24, color: colors.inkSoft }}>Nothing is marked on this day.</Text> : <OutsideJantri date={date} />}
            {next ? <LinkText icon="arrow-forward" label={`Next: ${next.en}, ${dayMonth(next.date)}`} onPress={() => onDate(next.date)} /> : null}
          </View>
        ) : null}
        {published.length ? (
          <View style={{ gap: 10 }}>
            {label(date === today ? "From Sikhe today" : "From Sikhe that day")}
            {published.map((p) => (
              <Link key={p.slug} href={articleHref(p.published, p.slug!)} asChild>
                <Pressable accessibilityRole="link">
                  <Text style={{ fontFamily: FONT.headline, fontSize: 17, lineHeight: 23, color: colors.ink }}>{p.headline}</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ——— Saved days ———

export function SavedDates({ today }: { today: string }) {
  const { saved, remove } = useSavedDates();
  const ics = () =>
    toIcs(
      saved.map((s) => ({ uid: `saved-${s.key}`, date: nextOccurrence(s, today) ?? s.date, title: s.title, remind: true })),
      "My saved Sikh dates",
    );
  if (!saved.length) return null;
  return (
    <View style={{ gap: SPACE.md }}>
      <Head title="Your saved dates" note="Kept on this device only; no account needed" />
      {saved.length ? (
        <>
          <Rows>
            {saved.map((s) => {
              const next = nextOccurrence(s, today);
              return (
                <View key={s.key} style={{ flexDirection: "row", gap: SPACE.md, alignItems: "flex-start" }}>
                  <View style={{ flex: 1 }}>
                    <Text variant="small">{s.title}</Text>
                    <Text variant="meta" color="inkFaint">{next ? `Next: ${longDay(next)}` : `Was ${longDay(s.date)}`}</Text>
                  </View>
                  <TextAction label="Remove" onPress={() => remove(s.key)} />
                </View>
              );
            })}
          </Rows>
          <TextAction label="Add all to my calendar (.ics, with reminders)" onPress={() => saveIcs("sikhe-saved-dates.ics", ics())} />
        </>
      ) : (
        <Text variant="small" color="inkFaint">Save a day from the panel beside the calendar and it will be listed here, ready to add to your own calendar with a reminder.</Text>
      )}
    </View>
  );
}

// ——— Eras and people ———

export function Eras() {
  const { colors } = useTheme();
  const [era, setEra] = useState<string>(ERAS[0].id);
  const [person, setPerson] = useState<string | null>(null);
  const groups = figureGroups();
  const figures = groups.flatMap((g) => g.figures);
  const current = ERAS.find((e) => e.id === era)!;
  const events = person ? figures.find((f) => f.name === person)?.events ?? [] : HISTORY_EVENTS.filter((e) => eraOf(e.date) === era).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <View style={{ gap: SPACE.md }}>
      <Head title="Explore Sikh history" note={`${HISTORY_EVENTS.length} dated events, by era or by person`} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.lg }} accessibilityRole="tablist">
        {ERAS.map((e) => (
          <TextAction key={e.id} label={e.name} active={!person && era === e.id} onPress={() => { setEra(e.id); setPerson(null); }} />
        ))}
      </View>
      {groups.map((g) => (
        <View key={g.id} style={{ gap: SPACE.xs }}>
          <Text variant="meta" color="inkFaint">{g.label}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.md, rowGap: SPACE.sm }}>
            {g.figures.map((f) => (
              <TextAction key={f.name} label={f.name} active={person === f.name} onPress={() => setPerson(person === f.name ? null : f.name)} />
            ))}
          </View>
        </View>
      ))}
      <Text variant="small" color="inkSoft" style={{ fontStyle: "italic" }}>{person ? `Events involving ${person}` : current.note}</Text>
      <View style={{ borderLeftWidth: 1, borderLeftColor: colors.line, marginLeft: 6 }}>
        {events.map((e) => (
          <Link key={e.id} href={`/calendar/history/${e.id}` as Href} asChild>
            <Pressable accessibilityRole="link" style={{ flexDirection: "row", gap: SPACE.md, paddingVertical: 6, paddingLeft: SPACE.md }}>
              <View style={{ position: "absolute", left: -4, top: 14, width: 7, height: 7, backgroundColor: colors.accent }} />
              <Text style={{ width: 128, fontFamily: FONT.sansMedium, fontSize: 12, color: colors.inkSoft }}>{longDay(e.date, false)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FONT.headline, fontSize: 15, lineHeight: 20, color: colors.ink }}>{e.title}</Text>
              </View>
            </Pressable>
          </Link>
        ))}
      </View>
    </View>
  );
}

// ——— Where the dates come from ———

export function AboutDates({ explain = false }: { explain?: boolean }) {
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 900;
  const [open, setOpen] = useState(explain);
  const box = useRef<ComponentRef<typeof View>>(null);
  // "Why dates differ" links from other pages open this and bring it into view.
  useEffect(() => {
    if (!explain) return;
    setOpen(true);
    const t = setTimeout(() => (box.current as unknown as HTMLElement | null)?.scrollIntoView?.({ behavior: "smooth", block: "start" }), 400);
    return () => clearTimeout(t);
  }, [explain]);
  const feed = feedUrl();
  const { from, to } = jantriRange();
  return (
    <View ref={box} style={{ gap: SPACE.lg, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: SPACE.lg }}>
      <Text variant="small" color="inkSoft" style={{ maxWidth: 820 }}>
        These dates come from the SGPC&apos;s printed Nanakshahi calendar, {longDay(from, false)} to {longDay(to, false)}. Your gurdwara may mark a day on a different date, because not everyone follows the same calendar.
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24, rowGap: 12 }}>
        <LinkText icon="calendar-outline" label="Add every day to my calendar" onPress={() => (feed ? Linking.openURL(subscribeUrl(feed)) : saveIcs("sikh-calendar.ics", jantriIcs()))} />
        <LinkText icon={open ? "chevron-up" : "chevron-down"} label={open ? "Hide the details" : "Why dates differ"} onPress={() => setOpen(!open)} />
        <LinkText icon="create-outline" label="Suggest a correction" onPress={() => Linking.openURL(`${CORRECTIONS}?title=${encodeURIComponent("Calendar correction: ")}&labels=calendar`)} />
      </View>
      {open ? (
        <View style={{ gap: SPACE.lg }}>
          <View style={{ flexDirection: wide ? "row" : "column", gap: SPACE.xl }}>
            {CALENDAR_SYSTEMS.map((s) => (
              <View key={s.name} style={{ flex: wide ? 1 : undefined, gap: 6 }}>
                <Text style={{ fontFamily: FONT.headline, fontSize: 17, lineHeight: 22, color: colors.ink }}>{s.name}</Text>
                <Text variant="small" color="inkSoft">{s.text}</Text>
                <Ext label={`Source: ${s.source.title} (Wikipedia)`} url={s.source.url} />
              </View>
            ))}
          </View>
          <Text variant="small" color="inkSoft">{METHOD.jantri}</Text>
          <Text variant="small" color="inkSoft">History anniversaries are the everyday (Gregorian) dates on which events happened, each checked against its cited source before it is added. They are not religious observances. Where the SGPC calendar marks the same event, Sikhe goes by the SGPC's day and gives the other as the historical date.</Text>
        </View>
      ) : null}
    </View>
  );
}

/** For the history event page. */
export { historyIcs, nextOccurrence };
export const wiki = wikipediaUrl;
