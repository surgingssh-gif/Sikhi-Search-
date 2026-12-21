import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { AboutDates, Agenda, ComingUp, DayPanel, Eras, Filters, MonthGrid, NewsArchive, OnThisDay, SavedDates, ThisMonth, Toolbar, YearView, type CalendarView, type Show } from "@/components/CalendarExplorer";
import { Screen } from "@/components/Screen";
import { localDate } from "@/lib/api";
import { longDay, nanakshahiDate } from "@/lib/calendar-explorer";
import { SPACE } from "@/theme/tokens";

const VIEWS: CalendarView[] = ["month", "year", "agenda"];

/**
 * The Sikh calendar: a month, year or agenda view of the SGPC Jantri and the
 * anniversaries of dated events in Sikh history, a panel for the chosen day,
 * On This Day, eras and people, and the news archive. The day and view are in
 * the address (/calendar?date=1704-12-22&view=month), so any day can be linked.
 */
export default function CalendarScreen() {
  const today = localDate();
  const params = useLocalSearchParams<{ date?: string; view?: string }>();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && !Number.isNaN(Date.parse(params.date)) ? params.date : today;
  const view: CalendarView = VIEWS.includes(params.view as CalendarView) ? (params.view as CalendarView) : "month";
  const [show, setShow] = useState<Set<Show>>(new Set(["gurpurab", "observance", "sangrand", "history"]));
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const mid = width >= 700;

  const go = (next: { date?: string; view?: CalendarView }) => router.setParams({ date: next.date ?? date, view: next.view ?? view });
  const onDate = (d: string) => go({ date: d });
  const ns = nanakshahiDate(today);

  return (
    <Screen masthead title="Sikh calendar" kicker={`${longDay(today)}${ns ? ` · ${ns.label} Nanakshahi` : ""}`}>
      <View style={{ gap: SPACE.lg }}>
        <Toolbar date={date} view={view} today={today} onDate={onDate} onView={(v) => go({ view: v })} />
        <Filters show={show} onToggle={(s) => setShow((prev) => { const n = new Set(prev); n.has(s) ? n.delete(s) : n.add(s); return n; })} />
        <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 40 : SPACE.xl }}>
          <View style={{ flex: wide ? 1.75 : undefined }}>
            {view === "month" && <MonthGrid date={date} today={today} show={show} onSelect={onDate} />}
            {view === "year" && <YearView date={date} today={today} show={show} onSelect={(d) => go({ date: d, view: "month" })} />}
            {view === "agenda" && <Agenda date={date} today={today} show={show} onSelect={onDate} />}
          </View>
          <View style={{ flex: wide ? 1 : undefined }}>
            <DayPanel date={date} today={today} />
          </View>
        </View>
      </View>

      <View style={{ marginTop: SPACE.xl }}>
        <OnThisDay date={date} onDate={onDate} />
      </View>

      <View style={{ flexDirection: mid ? "row" : "column", gap: 40, marginTop: SPACE.xl }}>
        <View style={{ flex: 1 }}>
          <ComingUp today={today} onDate={onDate} />
        </View>
        <View style={{ flex: 1 }}>
          <ThisMonth date={date} />
        </View>
        <View style={{ flex: 1 }}>
          <SavedDates today={today} />
        </View>
      </View>

      <View style={{ marginTop: SPACE.xl }}>
        <Eras />
      </View>

      <View style={{ marginTop: SPACE.xl }}>
        <NewsArchive date={date} />
      </View>

      <View style={{ marginTop: SPACE.xl }}>
        <AboutDates />
      </View>
    </Screen>
  );
}
