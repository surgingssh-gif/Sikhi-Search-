import { Link, router, type Href } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Image, Linking, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { articleHref } from "@/components/Magazine";
import { Text } from "@/components/Text";
import { TextAction } from "@/components/Discussions";
import type { CalendarEvent, HistoryEvent } from "@/lib/api";
import { kindOf } from "@/lib/calendar";
import {
  addDays,
  CALENDAR_SYSTEMS,
  dayContents,
  dayMonth,
  ERAS,
  eraOf,
  feedUrl,
  historicalFigures,
  historyIcs,
  historyInMonth,
  historyOnDay,
  isPunjab,
  jantriIcs,
  jantriRange,
  longDay,
  METHOD,
  monthGrid,
  nanakshahiDate,
  observanceIcs,
  observancesBetween,
  openGoogle,
  parseDate,
  rangeAround,
  relatedEntries,
  saveIcs,
  searchArchive,
  singleIcs,
  storyThreads,
  subscribeUrl,
  toIcs,
  upcoming,
  useArchive,
  type ArchiveEntry,
} from "@/lib/calendar-explorer";
import { DIASPORA_REGIONS, diasporaRegionOf } from "@/lib/desks";
import { useArticle } from "@/lib/history";
import { nextOccurrence, useSavedDates } from "@/lib/saved-dates";
import { HISTORY_EVENTS, wikipediaUrl } from "@ask-sikhi/core/history";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

export type CalendarView = "month" | "year" | "agenda";
export type Show = "gurpurab" | "observance" | "sangrand" | "history";
const SHOW: { key: Show; label: string }[] = [
  { key: "gurpurab", label: "Gurpurabs and major days" },
  { key: "observance", label: "Other observances" },
  { key: "sangrand", label: "Sangrand" },
  { key: "history", label: "History anniversaries" },
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CORRECTIONS = "https://github.com/surgingssh-gif/Sikhi-Search-/issues/new";

const showOf = (e: CalendarEvent): Show => (e.category === "sangrand" ? "sangrand" : e.major ? "gurpurab" : "observance");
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
  return <TextAction label={label} onPress={() => Linking.openURL(url)} />;
}

// ——— Toolbar ———

export function Toolbar({ date, view, today, onDate, onView }: { date: string; view: CalendarView; today: string; onDate: (d: string) => void; onView: (v: CalendarView) => void }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < 760;
  const [y, m] = [year(date), Number(date.slice(5, 7))];
  const step = (n: number) => {
    if (view === "year") return onDate(`${String(y + n).padStart(4, "0")}${date.slice(4, 7)}-01`);
    if (view === "agenda") return onDate(addDays(date, n * 30));
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    onDate(t.toISOString().slice(0, 10));
  };
  const title = view === "year" ? String(y) : view === "agenda" ? `From ${longDay(date, false)}` : `${MONTH_NAMES[m - 1]} ${y}`;
  return (
    <View style={{ gap: SPACE.sm }}>
      <View style={{ flexDirection: narrow ? "column" : "row", alignItems: narrow ? "stretch" : "center", gap: SPACE.md, borderBottomWidth: hairline, borderBottomColor: colors.line, paddingBottom: SPACE.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.md, flex: 1 }}>
          <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel={`Previous ${view === "year" ? "year" : "month"}`} hitSlop={8}>
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 18, color: colors.inkSoft }}>‹</Text>
          </Pressable>
          <Text style={{ fontFamily: FONT.headline, fontSize: narrow ? 22 : 28, lineHeight: narrow ? 28 : 34, color: colors.ink, minWidth: narrow ? 0 : 230 }} accessibilityRole="header" accessibilityLiveRegion="polite">
            {title}
          </Text>
          <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel={`Next ${view === "year" ? "year" : "month"}`} hitSlop={8}>
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 18, color: colors.inkSoft }}>›</Text>
          </Pressable>
          <TextAction label="Today" active={date === today} onPress={() => onDate(today)} />
        </View>
        <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "center" }} accessibilityRole="tablist">
          {(["month", "year", "agenda"] as const).map((v) => (
            <TextAction key={v} label={v[0]!.toUpperCase() + v.slice(1)} active={view === v} onPress={() => onView(v)} />
          ))}
        </View>
        <GoTo onDate={onDate} />
      </View>
    </View>
  );
}

/** Type a date ("26 December 1704") or the name of a day or event, and pick it. */
function GoTo({ onDate }: { onDate: (d: string) => void }) {
  const { colors } = useTheme();
  const [q, setQ] = useState("");
  const parsed = parseDate(q);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 3 || parsed) return [];
    const { from, to } = jantriRange();
    const obs = observancesBetween(from, to)
      .filter((e) => e.category !== "sangrand" && (e.en.toLowerCase().includes(t) || e.pa.includes(q.trim())))
      .slice(0, 4)
      .map((e) => ({ key: `o${e.id}${e.date}`, label: e.en, sub: longDay(e.date), go: () => onDate(e.date) }));
    const hist = HISTORY_EVENTS.filter((e) => `${e.title} ${(e.people ?? []).join(" ")} ${(e.places ?? []).join(" ")}`.toLowerCase().includes(t))
      .slice(0, 4)
      .map((e) => ({ key: `h${e.id}`, label: e.title, sub: longDay(e.date), go: () => router.push(`/calendar/history/${e.id}` as Href) }));
    return [...obs, ...hist];
  }, [q, parsed, onDate]);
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
        placeholder="Go to a date or a day"
        placeholderTextColor={colors.inkFaint}
        accessibilityLabel="Go to a date, such as 26 December 1704, or search for a day or event"
        style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.ink, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 6 }}
      />
      {(parsed || hits.length > 0) && (
        <View style={{ position: Platform.OS === "web" ? "absolute" : "relative", top: Platform.OS === "web" ? 34 : 0, left: 0, right: 0, backgroundColor: colors.bg, borderWidth: hairline, borderColor: colors.line, paddingHorizontal: SPACE.sm }}>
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

export function Filters({ show, onToggle }: { show: Set<Show>; onToggle: (s: Show) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.lg, alignItems: "center" }}>
      <Text variant="meta" color="inkFaint">Show</Text>
      {SHOW.map((s) => (
        <Pressable key={s.key} onPress={() => onToggle(s.key)} accessibilityRole="checkbox" accessibilityState={{ checked: show.has(s.key) }} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, backgroundColor: show.has(s.key) ? dotColor(s.key, colors) : "transparent", borderWidth: 1, borderColor: dotColor(s.key, colors) }} />
          <Text style={{ fontFamily: show.has(s.key) ? FONT.sansMedium : FONT.sans, fontSize: 12, color: show.has(s.key) ? colors.ink : colors.inkFaint }}>{s.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const dotColor = (s: Show, colors: ReturnType<typeof useTheme>["colors"]) => (s === "gurpurab" ? colors.accent : s === "history" ? colors.inkSoft : s === "sangrand" ? colors.inkFaint : colors.accentInk);

// ——— Month, year and agenda ———

export function MonthGrid({ date, today, show, onSelect }: { date: string; today: string; show: Set<Show>; onSelect: (d: string) => void }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < 760;
  const [y, m] = [year(date), Number(date.slice(5, 7))];
  const weeks = monthGrid(y, m);
  const first = weeks[0]![0]!;
  const last = weeks.at(-1)!.at(-1)!;
  const obs = observancesBetween(first, last).filter((e) => show.has(showOf(e)));
  const byDay = new Map<string, CalendarEvent[]>();
  for (const e of obs) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  return (
    <View accessibilityRole="grid" accessibilityLabel={`${MONTH_NAMES[m - 1]} ${y}`}>
      <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.rule }}>
        {WEEKDAYS.map((w) => (
          <Text key={w} variant="label" color="inkFaint" style={{ flex: 1, paddingBottom: 6, fontSize: 9.5 }}>
            {narrow ? w[0] : w}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={{ flexDirection: "row", borderBottomWidth: hairline, borderBottomColor: colors.line }}>
          {week.map((d, i) => {
            const inMonth = Number(d.slice(5, 7)) === m;
            const events = byDay.get(d) ?? [];
            const hist = show.has("history") ? historyOnDay(d) : [];
            const ns = nanakshahiDate(d);
            const selected = d === date;
            const isToday = d === today;
            const count = events.length + hist.length;
            const label = [longDay(d), ns ? `${ns.label} Nanakshahi` : null, ...events.map((e) => e.en), ...hist.map((h) => `${h.date.slice(0, 4)}: ${h.title}`)].filter(Boolean).join(". ");
            return (
              <Pressable
                key={d}
                onPress={() => onSelect(d)}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                style={({ hovered }: { hovered?: boolean }) => ({
                  flex: 1,
                  minHeight: narrow ? 52 : 104,
                  paddingHorizontal: narrow ? 3 : 8,
                  paddingVertical: 6,
                  borderLeftWidth: i ? hairline : 0,
                  borderLeftColor: colors.line,
                  backgroundColor: selected ? colors.sunken : hovered ? colors.sunken : "transparent",
                  borderTopWidth: 2,
                  borderTopColor: selected ? colors.ink : "transparent",
                  opacity: inMonth ? 1 : 0.4,
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 2 }}>
                  <Text
                    style={{
                      fontFamily: isToday ? FONT.serifBold : FONT.serif,
                      fontSize: narrow ? 14 : 17,
                      color: isToday ? colors.accentInk : colors.ink,
                      textDecorationLine: isToday ? "underline" : "none",
                    }}
                  >
                    {Number(d.slice(8))}
                  </Text>
                  {ns && !narrow && (
                    <Text variant="meta" color={ns.day === 1 ? "accentInk" : "inkFaint"} style={{ fontSize: 10 }}>
                      {ns.day === 1 ? `1 ${ns.month}` : ns.day}
                    </Text>
                  )}
                </View>
                {narrow ? (
                  count > 0 && (
                    <View style={{ flexDirection: "row", gap: 2, marginTop: 4, flexWrap: "wrap" }}>
                      {[...events.map((e) => showOf(e)), ...hist.map(() => "history" as Show)].slice(0, 4).map((s, k) => (
                        <View key={k} style={{ width: 5, height: 5, backgroundColor: dotColor(s, colors) }} />
                      ))}
                    </View>
                  )
                ) : (
                  <View style={{ gap: 2, marginTop: 4 }}>
                    {events.slice(0, 2).map((e) => (
                      <Text key={e.id} numberOfLines={1} style={{ fontFamily: e.major ? FONT.sansMedium : FONT.sans, fontSize: 10.5, lineHeight: 14, color: e.major ? colors.accentInk : e.category === "sangrand" ? colors.inkFaint : colors.inkSoft }}>
                        {e.category === "sangrand" ? `Sangrand · ${e.ns.split(" ")[1]}` : e.en}
                      </Text>
                    ))}
                    {events.length < 2 &&
                      hist.slice(0, 2 - events.length).map((h) => (
                        <Text key={h.id} numberOfLines={1} style={{ fontFamily: FONT.displayItalic, fontSize: 10.5, lineHeight: 14, color: colors.inkSoft }}>
                          {h.date.slice(0, 4)} · {h.title}
                        </Text>
                      ))}
                    {count > 2 && <Text variant="meta" color="inkFaint" style={{ fontSize: 10 }}>+{count - 2} more</Text>}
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

export function YearView({ date, today, show, onSelect }: { date: string; today: string; show: Set<Show>; onSelect: (d: string) => void }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const cols = width < 640 ? 2 : width < 1000 ? 3 : 4;
  const y = year(date);
  const obs = observancesBetween(`${y}-01-01`, `${y}-12-31`).filter((e) => show.has(showOf(e)));
  const marked = new Map<string, Show>();
  for (const e of obs) if (!marked.has(e.date) || e.major) marked.set(e.date, showOf(e));
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -SPACE.md }}>
      {MONTH_NAMES.map((name, mi) => (
        <View key={name} style={{ width: `${100 / cols}%`, paddingHorizontal: SPACE.md, paddingBottom: SPACE.lg }}>
          <Pressable onPress={() => onSelect(`${String(y).padStart(4, "0")}-${String(mi + 1).padStart(2, "0")}-01`)} accessibilityRole="button">
            <Text style={{ fontFamily: FONT.headline, fontSize: 15, color: colors.ink, borderBottomWidth: hairline, borderBottomColor: colors.line, paddingBottom: 4, marginBottom: 4 }}>{name}</Text>
          </Pressable>
          {monthGrid(y, mi + 1).map((week) => (
            <View key={week[0]} style={{ flexDirection: "row" }}>
              {week.map((d) => {
                const inMonth = Number(d.slice(5, 7)) === mi + 1;
                const mark = inMonth ? (marked.get(d) ?? (show.has("history") && historyOnDay(d).length ? "history" : null)) : null;
                return (
                  <Pressable key={d} onPress={() => inMonth && onSelect(d)} disabled={!inMonth} accessibilityLabel={inMonth ? longDay(d) : undefined} style={{ flex: 1, alignItems: "center", paddingVertical: 2 }}>
                    <Text style={{ fontFamily: d === today ? FONT.sansBold : FONT.sans, fontSize: 11, color: !inMonth ? "transparent" : d === date ? colors.accentInk : colors.inkSoft }}>{Number(d.slice(8))}</Text>
                    <View style={{ width: 4, height: 4, marginTop: 1, backgroundColor: mark ? dotColor(mark, colors) : "transparent" }} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Agenda({ date, today, show, onSelect }: { date: string; today: string; show: Set<Show>; onSelect: (d: string) => void }) {
  const { colors } = useTheme();
  const to = addDays(date, 89);
  const items: { date: string; key: string; title: string; sub: string; major: boolean; href?: Href }[] = [];
  for (const e of observancesBetween(date, to).filter((e) => show.has(showOf(e)))) items.push({ date: e.date, key: `${e.id}${e.date}`, title: e.en, sub: [e.ns, kindOf(e)].filter(Boolean).join(" · "), major: e.major });
  if (show.has("history"))
    for (let d = date; d <= to; d = addDays(d, 1))
      for (const h of historyOnDay(d)) items.push({ date: d, key: `h${h.id}${d}`, title: h.title, sub: `${year(d) - year(h.date)} years since ${h.date.slice(0, 4)}`, major: false, href: `/calendar/history/${h.id}` as Href });
  items.sort((a, b) => a.date.localeCompare(b.date) || Number(b.major) - Number(a.major));
  const months = new Map<string, typeof items>();
  for (const it of items) months.set(it.date.slice(0, 7), [...(months.get(it.date.slice(0, 7)) ?? []), it]);
  if (!items.length)
    return <Text variant="small" color="inkFaint">Nothing in the next 90 days with these filters{date > jantriRange().to ? `. The SGPC has printed dates up to ${longDay(jantriRange().to, false)}; later observances appear when its next Jantri is out` : ""}.</Text>;
  return (
    <View style={{ gap: SPACE.lg }}>
      {[...months].map(([month, list]) => (
        <View key={month} style={{ gap: 4 }}>
          <Text variant="label">{MONTH_NAMES[Number(month.slice(5)) - 1]} {month.slice(0, 4)}</Text>
          <Rows>
            {list.map((it) => (
              <Pressable key={it.key} onPress={() => (it.href ? router.push(it.href) : onSelect(it.date))} accessibilityRole="link" style={{ flexDirection: "row", gap: SPACE.md, alignItems: "baseline" }}>
                <Text style={{ width: 64, fontFamily: FONT.sansMedium, fontSize: 12, color: it.date === today ? colors.accentInk : colors.inkSoft }}>{longDay(it.date).split(" ").slice(0, 3).join(" ").replace(",", "")}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: it.major ? FONT.headline : FONT.serif, fontSize: 15, lineHeight: 20, color: it.major ? colors.ink : colors.inkSoft }}>{it.title}</Text>
                  <Text variant="meta" color="inkFaint">{it.sub}</Text>
                </View>
              </Pressable>
            ))}
          </Rows>
        </View>
      ))}
    </View>
  );
}

// ——— The selected day ———

function SaveActions({ itemKey, title, date, kind, ics, description }: { itemKey: string; title: string; date: string; kind: "observance" | "history"; ics: ReturnType<typeof observanceIcs>; description?: string }) {
  const { isSaved, toggle } = useSavedDates();
  const saved = isSaved(itemKey);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md, marginTop: 4 }}>
      <TextAction label={saved ? "Saved ✓" : "Save"} active={saved} onPress={() => toggle({ key: itemKey, title, date, kind })} />
      <TextAction label="Google Calendar" onPress={() => openGoogle({ date: ics.date, title: ics.title, description: description ?? ics.description })} />
      <TextAction label="Apple / Outlook (.ics)" onPress={() => saveIcs(`${ics.uid}.ics`, singleIcs(ics))} />
    </View>
  );
}

export function DayPanel({ date, today }: { date: string; today: string }) {
  const { colors } = useTheme();
  const { observances, history, ns } = dayContents(date);
  const { from, to } = jantriRange();
  const archive = useArchive(date, date);
  const published = archive.entries.filter((e) => e.published === date);
  return (
    <View style={{ gap: SPACE.lg }}>
      <View style={{ gap: 4 }}>
        <Text variant="label" color="inkFaint">{date === today ? "Today" : "Selected day"}</Text>
        <Text style={{ fontFamily: FONT.headline, fontSize: 24, lineHeight: 30, color: colors.ink }}>{longDay(date)}</Text>
        {ns ? (
          <Text variant="small" color="inkSoft">
            {ns.label} Nanakshahi · <Text style={{ fontFamily: FONT.gurmukhi, fontSize: 15 }}>{ns.labelPa}</Text>
          </Text>
        ) : (
          <Text variant="meta" color="inkFaint">No Nanakshahi date shown: the SGPC Jantris Sikhe uses cover {longDay(from, false)} to {longDay(to, false)}, and dates outside them are not estimated.</Text>
        )}
      </View>

      <View style={{ gap: SPACE.sm }}>
        <Text variant="label">Observances</Text>
        {observances.length ? (
          <Rows>
            {observances.map((e) => (
              <View key={e.id} style={{ gap: 2 }}>
                <Text style={{ fontFamily: e.major ? FONT.headline : FONT.serif, fontSize: e.major ? 17 : 15, lineHeight: 22, color: e.major ? colors.accentInk : colors.ink }}>{e.en}</Text>
                {e.category !== "sangrand" && <Text style={{ fontFamily: FONT.gurmukhi, fontSize: 15, lineHeight: 24, color: colors.inkSoft }}>{e.pa}</Text>}
                <Text variant="meta" color="inkFaint">{[e.ns, kindOf(e)].filter(Boolean).join(" · ")}</Text>
                <Text variant="meta" color="inkFaint" style={{ fontStyle: "italic" }}>{e.category === "sangrand" ? METHOD.sangrand : METHOD.jantri}</Text>
                <SaveActions itemKey={`obs:${e.id}:${e.date}`} title={e.en} date={e.date} kind="observance" ics={observanceIcs(e)} />
              </View>
            ))}
          </Rows>
        ) : (
          <Text variant="small" color="inkFaint">{ns ? "No observance in the SGPC Jantri on this day." : "Outside the printed Jantri years."}</Text>
        )}
      </View>

      <View style={{ gap: SPACE.sm }}>
        <Text variant="label">On {dayMonth(date)} in Sikh history</Text>
        {history.length ? (
          <Rows>
            {history.map((h) => (
              <Link key={h.id} href={`/calendar/history/${h.id}` as Href} asChild>
                <Pressable accessibilityRole="link" style={{ flexDirection: "row", gap: SPACE.md }}>
                  <Text style={{ fontFamily: FONT.headline, fontSize: 17, color: colors.accentInk, width: 46 }}>{h.date.slice(0, 4)}</Text>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: FONT.headline, fontSize: 15, lineHeight: 20, color: colors.ink }}>{h.title}</Text>
                    <Text variant="meta" color="inkFaint">{year(date) - year(h.date) > 0 ? `${year(date) - year(h.date)} years before this date` : ""}</Text>
                  </View>
                </Pressable>
              </Link>
            ))}
          </Rows>
        ) : (
          <Text variant="small" color="inkFaint">No event in Sikhe's history database falls on {dayMonth(date)}. Events are added only when a source confirms the date.</Text>
        )}
      </View>

      <View style={{ gap: SPACE.sm }}>
        <Text variant="label">Published by Sikhe this day</Text>
        {published.length ? (
          <Rows>{published.slice(0, 6).map((e) => <ArchiveRow key={e.headline} entry={e} compact />)}</Rows>
        ) : (
          <Text variant="small" color="inkFaint">
            {archive.loading
              ? "Looking…"
              : archive.firstIssue && date < archive.firstIssue
                ? `Sikhe began publishing on ${longDay(archive.firstIssue, false)}. For earlier days, the history entries above link to their sources.`
                : date > today
                  ? "This day hasn't come yet."
                  : "No issue was published on this day."}
          </Text>
        )}
      </View>
    </View>
  );
}

// ——— On this day, coming up, this month ———

export function OnThisDay({ date, onDate }: { date: string; onDate: (d: string) => void }) {
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 900;
  const events = historyOnDay(date);
  const lead = events[0];
  // No pictures beside martyrdoms or 1984: an archive photo there can be graphic.
  const pictured = lead && !lead.tags.some((t) => t === "shaheedi" || t === "1984");
  const { data } = useArticle(pictured ? lead.wiki : "");
  const image = pictured ? data?.article.image : null;
  const nearest = useMemo(() => {
    if (events.length) return null;
    const md = date.slice(5);
    const sorted = [...HISTORY_EVENTS].sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5)));
    return { before: [...sorted].reverse().find((e) => e.date.slice(5) < md) ?? sorted.at(-1), after: sorted.find((e) => e.date.slice(5) > md) ?? sorted[0] };
  }, [date, events.length]);
  return (
    <View style={{ gap: SPACE.md }}>
      <Head
        title={`On this day · ${dayMonth(date)}`}
        note="Events that happened on this date in different centuries, each checked against its cited source"
        right={
          <View style={{ flexDirection: "row", gap: SPACE.md }}>
            <TextAction label={`‹ ${dayMonth(addDays(date, -1))}`} onPress={() => onDate(addDays(date, -1))} />
            <TextAction label={`${dayMonth(addDays(date, 1))} ›`} onPress={() => onDate(addDays(date, 1))} />
          </View>
        }
      />
      {events.length ? (
        <View style={{ flexDirection: wide ? "row" : "column", gap: SPACE.xl }}>
          <View style={{ flex: 1.6, gap: 0 }}>
            {events.map((e, i) => (
              <Link key={e.id} href={`/calendar/history/${e.id}` as Href} asChild>
                <Pressable accessibilityRole="link" style={{ flexDirection: "row", gap: SPACE.lg, paddingVertical: SPACE.md, borderTopWidth: i ? hairline : 0, borderTopColor: colors.line }}>
                  <Text style={{ fontFamily: FONT.display, fontSize: wide ? 44 : 32, lineHeight: wide ? 46 : 36, color: colors.accentInk, width: wide ? 120 : 84, letterSpacing: -1 }}>{e.date.slice(0, 4)}</Text>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontFamily: FONT.headline, fontSize: 19, lineHeight: 24, color: colors.ink }}>{e.title}</Text>
                    <Text variant="small" color="inkSoft">{e.summary}</Text>
                    <Text variant="meta" color="inkFaint">{ERAS.find((x) => x.id === eraOf(e.date))!.name} · Read more ›</Text>
                  </View>
                </Pressable>
              </Link>
            ))}
          </View>
          {image && lead && (
            <View style={{ flex: 1, gap: 4 }}>
              <Image source={{ uri: image }} style={{ width: "100%", aspectRatio: 4 / 3, backgroundColor: colors.sunken }} resizeMode="cover" accessibilityLabel={`Image from the Wikipedia article on ${lead.wiki}`} />
              <Text variant="meta" color="inkFaint">From the Wikipedia article “{lead.wiki}”, shown as an archival or contextual image, not a record of the day itself. See the article for its licence.</Text>
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: SPACE.sm }}>
          <Text variant="small" color="inkSoft">No event in Sikhe's history database happened on {dayMonth(date)}. We don't fill a day with unconfirmed events.</Text>
          {nearest && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.lg }}>
              {nearest.before && <TextAction label={`‹ ${dayMonth(nearest.before.date)}: ${nearest.before.title}`} onPress={() => onDate(`${date.slice(0, 4)}-${nearest.before!.date.slice(5)}`)} />}
              {nearest.after && <TextAction label={`${dayMonth(nearest.after.date)}: ${nearest.after.title} ›`} onPress={() => onDate(`${date.slice(0, 4)}-${nearest.after!.date.slice(5)}`)} />}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

export function ComingUp({ today, onDate }: { today: string; onDate: (d: string) => void }) {
  const { colors } = useTheme();
  const next = upcoming(today, 8);
  const anniversaries: { e: HistoryEvent; on: string }[] = [];
  for (let d = today; d <= addDays(today, 45); d = addDays(d, 1)) for (const e of historyOnDay(d)) anniversaries.push({ e, on: d });
  return (
    <View style={{ gap: SPACE.md }}>
      <Head title="Coming up" note="Major days in the SGPC Jantri" />
      {next.length ? (
        <Rows>
          {next.map((e) => (
            <Pressable key={e.id + e.date} onPress={() => onDate(e.date)} accessibilityRole="button" style={{ gap: 1 }}>
              <Text variant="meta" color="accentInk">{longDay(e.date)}</Text>
              <Text style={{ fontFamily: FONT.headline, fontSize: 15, lineHeight: 20, color: colors.ink }}>{e.en}</Text>
            </Pressable>
          ))}
        </Rows>
      ) : (
        <Text variant="small" color="inkFaint">The printed Jantri ends on {longDay(jantriRange().to, false)}.</Text>
      )}
      <Text variant="label" style={{ marginTop: SPACE.sm }}>Anniversaries ahead</Text>
      <Rows>
        {anniversaries.slice(0, 6).map(({ e, on }) => (
          <Link key={e.id} href={`/calendar/history/${e.id}` as Href} asChild>
            <Pressable accessibilityRole="link">
              <Text variant="meta" color="inkFaint">{dayMonth(on)} · {year(on) - year(e.date)} years</Text>
              <Text variant="small">{e.title}</Text>
            </Pressable>
          </Link>
        ))}
      </Rows>
    </View>
  );
}

export function ThisMonth({ date }: { date: string }) {
  const { colors } = useTheme();
  const m = Number(date.slice(5, 7));
  const events = historyInMonth(m);
  return (
    <View style={{ gap: SPACE.md }}>
      <Head title={`${MONTH_NAMES[m - 1]} in Sikh history`} note={`${events.length} dated event${events.length === 1 ? "" : "s"}`} />
      {events.length ? (
        <Rows>
          {events.map((e) => (
            <Link key={e.id} href={`/calendar/history/${e.id}` as Href} asChild>
              <Pressable accessibilityRole="link" style={{ flexDirection: "row", gap: SPACE.md }}>
                <Text style={{ width: 52, fontFamily: FONT.sansMedium, fontSize: 12, color: colors.inkSoft }}>{Number(e.date.slice(8))} {MONTH_NAMES[m - 1]!.slice(0, 3)}</Text>
                <View style={{ flex: 1 }}>
                  <Text variant="small">{e.title}</Text>
                  <Text variant="meta" color="inkFaint">{e.date.slice(0, 4)}</Text>
                </View>
              </Pressable>
            </Link>
          ))}
        </Rows>
      ) : (
        <Text variant="small" color="inkFaint">No dated events this month yet.</Text>
      )}
    </View>
  );
}

export function SavedDates({ today }: { today: string }) {
  const { saved, remove } = useSavedDates();
  const ics = () =>
    toIcs(
      saved.map((s) => ({ uid: `saved-${s.key}`, date: nextOccurrence(s, today) ?? s.date, title: s.title, remind: true })),
      "My saved Sikh dates",
    );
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
  const figures = historicalFigures();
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
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md, alignItems: "center" }}>
        <Text variant="meta" color="inkFaint">People</Text>
        {figures.map((f) => (
          <TextAction key={f.name} label={f.name} active={person === f.name} onPress={() => setPerson(person === f.name ? null : f.name)} />
        ))}
      </View>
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

// ——— News archive ———

function ArchiveRow({ entry, compact, onFollow }: { entry: ArchiveEntry; compact?: boolean; onFollow?: () => void }) {
  const { colors } = useTheme();
  const open = () => (entry.kind === "article" && entry.slug ? router.push(articleHref(entry.published, entry.slug)) : entry.source && Linking.openURL(entry.source.url));
  return (
    <View style={{ gap: 2 }}>
      <Text variant="meta" color="inkFaint">
        <Text variant="meta" color="accentInk">{entry.section}</Text> · Published {longDay(entry.published, false)}
        {entry.kind === "brief" && entry.source ? ` · From ${entry.source.name}` : ""}
      </Text>
      <Pressable onPress={open} accessibilityRole="link">
        {({ hovered }: { hovered?: boolean }) => (
          <Text style={{ fontFamily: FONT.headline, fontSize: compact ? 14.5 : 16, lineHeight: compact ? 19 : 21, color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }}>{entry.headline}</Text>
        )}
      </Pressable>
      {!compact && <Text variant="small" color="inkSoft" numberOfLines={2}>{entry.dek}</Text>}
      {onFollow && <TextAction label="Follow this story ›" onPress={onFollow} />}
    </View>
  );
}

function StoryTimeline({ thread, title }: { thread: ArchiveEntry[]; title?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: SPACE.sm }}>
      {title && <Text style={{ fontFamily: FONT.headline, fontSize: 17, color: colors.ink }}>{title}</Text>}
      <View style={{ borderLeftWidth: 1, borderLeftColor: colors.line, marginLeft: 4 }}>
        {thread.map((e) => (
          <View key={e.headline + e.published} style={{ paddingLeft: SPACE.md, paddingBottom: SPACE.sm }}>
            <View style={{ position: "absolute", left: -4, top: 4, width: 7, height: 7, backgroundColor: colors.ink }} />
            <ArchiveRow entry={e} compact />
          </View>
        ))}
      </View>
    </View>
  );
}

const SPANS = [
  { key: "day", label: "That day" },
  { key: "week", label: "That week" },
  { key: "month", label: "That month" },
  { key: "year", label: "That year" },
  { key: "all", label: "Everything" },
] as const;
const REGIONS = [{ key: "punjab", label: "Punjab" }, ...DIASPORA_REGIONS] as const;

export function NewsArchive({ date }: { date: string }) {
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 900;
  const [span, setSpan] = useState<(typeof SPANS)[number]["key"]>("month");
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [region, setRegion] = useState<string | null>(null);
  const [follow, setFollow] = useState<ArchiveEntry | null>(null);
  const [from, to] = rangeAround(date, query.trim() ? "all" : span);
  const archive = useArchive(from, to);
  const regionOf = (e: ArchiveEntry) => {
    const text = `${e.headline} ${e.dek}`;
    return diasporaRegionOf({ headline: e.headline, body: e.dek }) ?? (isPunjab(text) ? "punjab" : null);
  };
  const searched = searchArchive(archive.entries, query);
  const topics = [...new Set(searched.map((e) => e.section))].sort();
  const shown = searched.filter((e) => (!topic || e.section === topic) && (!region || regionOf(e) === region));
  const threads = useMemo(() => storyThreads(archive.entries).filter((t) => t.length >= 3).slice(0, 4), [archive.entries]);
  const followed = follow ? [follow, ...relatedEntries(follow, archive.entries)].sort((a, b) => a.published.localeCompare(b.published)) : null;
  const [page, setPage] = useState(0);
  const PAGE = 12;
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);

  return (
    <View style={{ gap: SPACE.md }}>
      <Head title="News archive" note="Everything Sikhe has published, by the day it was published. The day a story was published is not always the day its events happened." />
      <View style={{ flexDirection: wide ? "row" : "column", gap: SPACE.md, alignItems: wide ? "center" : "stretch" }}>
        <TextInput
          value={query}
          onChangeText={(t) => { setQuery(t); setPage(0); setFollow(null); }}
          placeholder="Search every story: kirpan, Akal Takht, Brampton…"
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel="Search the news archive"
          style={{ flex: 1, fontFamily: FONT.serif, fontSize: 15, color: colors.ink, borderBottomWidth: 1, borderBottomColor: colors.rule, paddingVertical: 6 }}
        />
        {!query.trim() && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md }}>
            {SPANS.map((s) => (
              <TextAction key={s.key} label={s.label} active={span === s.key} onPress={() => { setSpan(s.key); setPage(0); }} />
            ))}
          </View>
        )}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md, alignItems: "center" }}>
        <Text variant="meta" color="inkFaint">Where</Text>
        <TextAction label="Anywhere" active={!region} onPress={() => setRegion(null)} />
        {REGIONS.map((r) => (
          <TextAction key={r.key} label={r.label} active={region === r.key} onPress={() => { setRegion(region === r.key ? null : r.key); setPage(0); }} />
        ))}
      </View>
      {topics.length > 1 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md, alignItems: "center" }}>
          <Text variant="meta" color="inkFaint">Topic</Text>
          <TextAction label="All" active={!topic} onPress={() => setTopic(null)} />
          {topics.map((t) => (
            <TextAction key={t} label={t} active={topic === t} onPress={() => { setTopic(topic === t ? null : t); setPage(0); }} />
          ))}
        </View>
      )}
      <Text variant="meta" color="inkFaint">
        {archive.loading
          ? "Loading the issues…"
          : `${shown.length} stor${shown.length === 1 ? "y" : "ies"}${query.trim() ? ` matching “${query.trim()}”` : span === "all" ? "" : `, ${SPANS.find((s) => s.key === span)!.label.toLowerCase()} (${longDay(from, false)}${from === to ? "" : ` to ${longDay(to, false)}`})`}${archive.firstIssue ? `. Sikhe has published since ${longDay(archive.firstIssue, false)}.` : ""}`}
      </Text>

      {followed ? (
        <View style={{ gap: SPACE.sm }}>
          <TextAction label="‹ Back to the list" onPress={() => setFollow(null)} />
          <StoryTimeline thread={followed} title={followed.length > 1 ? "How the story developed" : "No related coverage found in these issues"} />
        </View>
      ) : (
        <View style={{ flexDirection: wide ? "row" : "column", gap: SPACE.xl }}>
          <View style={{ flex: 1.5 }}>
            {shown.length ? (
              <Rows>{shown.slice(at * PAGE, at * PAGE + PAGE).map((e) => <ArchiveRow key={e.headline + e.published} entry={e} onFollow={relatedEntries(e, archive.entries).length ? () => setFollow(e) : undefined} />)}</Rows>
            ) : (
              !archive.loading && (
                <Text variant="small" color="inkFaint">
                  {archive.firstIssue && to < archive.firstIssue ? `Sikhe began publishing on ${longDay(archive.firstIssue, false)}, so there is no Sikhe reporting from this period.` : "No stories match."}
                </Text>
              )
            )}
            {pages > 1 && (
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: hairline, borderTopColor: colors.line, paddingTop: SPACE.sm }}>
                <TextAction label="‹ Newer" disabled={at === 0} onPress={() => setPage(at - 1)} />
                <Text variant="meta" color="inkFaint">Page {at + 1} of {pages}</Text>
                <TextAction label="Older ›" disabled={at + 1 >= pages} onPress={() => setPage(at + 1)} />
              </View>
            )}
          </View>
          {threads.length > 0 && !query.trim() && (
            <View style={{ flex: 1, gap: SPACE.lg }}>
              <Text variant="label">Developing stories</Text>
              <Text variant="meta" color="inkFaint">Stories Sikhe followed over several days, matched by their headlines, oldest first.</Text>
              {threads.map((t) => (
                <StoryTimeline key={t[0]!.headline} thread={t} />
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ——— Method, exports and corrections ———

export function AboutDates() {
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 900;
  const feed = feedUrl();
  const { from, to } = jantriRange();
  return (
    <View style={{ gap: SPACE.md }}>
      <Head title="About these dates" note="Sikh institutions do not all keep the same calendar. Here is which one each date comes from." />
      <View style={{ flexDirection: wide ? "row" : "column", gap: SPACE.xl }}>
        {CALENDAR_SYSTEMS.map((s) => (
          <View key={s.name} style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontFamily: FONT.headline, fontSize: 15, color: colors.ink }}>{s.name}</Text>
            <Text variant="small" color="inkSoft">{s.text}</Text>
            <Ext label={`Source: ${s.source.title} (Wikipedia)`} url={s.source.url} />
          </View>
        ))}
      </View>
      <Rows>
        {[
          <Text key="a" variant="small" color="inkSoft"><Text variant="small" style={{ fontFamily: FONT.serifBold }}>Observances</Text> are taken from the SGPC's printed Jantris for {longDay(from, false)} to {longDay(to, false)}, via the open-source nanakshahi-jantri project. Nothing is calculated or estimated: years the SGPC hasn't printed show no observances.</Text>,
          <Text key="b" variant="small" color="inkSoft"><Text variant="small" style={{ fontFamily: FONT.serifBold }}>History anniversaries</Text> are the Gregorian dates on which events happened, as given in each event's cited source; a script checks every date against its source before it is added. They are not religious observances.</Text>,
          <Text key="c" variant="small" color="inkSoft"><Text variant="small" style={{ fontFamily: FONT.serifBold }}>News</Text> is listed by the day Sikhe published it.</Text>,
        ]}
      </Rows>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.lg }}>
        {feed && <Ext label="Subscribe to the Sikh calendar (updates when a new Jantri is printed)" url={subscribeUrl(feed)} />}
        <TextAction label="Download every observance (.ics)" onPress={() => saveIcs("sikh-calendar.ics", jantriIcs())} />
        <Ext label="Suggest a correction" url={`${CORRECTIONS}?title=${encodeURIComponent("Calendar correction: ")}&labels=calendar`} />
      </View>
    </View>
  );
}

/** For the history event page. */
export { historyIcs, nextOccurrence };
export const wiki = wikipediaUrl;
