import { router, useLocalSearchParams } from "expo-router";
import { useRef, type ComponentRef } from "react";
import { useWindowDimensions, View } from "react-native";
import { AboutDates, DayList, DayPanel, Key, MonthGrid, OutsideJantri, SavedDates, SmallMonth, Toolbar, YearView, type CalendarView } from "@/components/CalendarExplorer";
import { Screen } from "@/components/Screen";
import { localDate } from "@/lib/api";
import { addDays, jantriRange } from "@/lib/calendar-explorer";
import { SPACE } from "@/theme/tokens";

const VIEWS: CalendarView[] = ["month", "year", "agenda"];

/**
 * The Sikh calendar: one big month with paintings on the major days and the
 * chosen day in a box beneath it, or the year, or a list. Phones get a small
 * month with the coming days listed under it. The day and view are in the
 * address (/calendar?date=1704-12-22&view=month), so any day can be linked.
 */
export default function CalendarScreen() {
  const today = localDate();
  const params = useLocalSearchParams<{ date?: string; view?: string; why?: string }>();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && !Number.isNaN(Date.parse(params.date)) ? params.date : today;
  const view: CalendarView = VIEWS.includes(params.view as CalendarView) ? (params.view as CalendarView) : "month";
  const phone = useWindowDimensions().width < 760;
  const panel = useRef<ComponentRef<typeof View>>(null);

  const go = (next: { date?: string; view?: CalendarView }) => router.setParams({ date: next.date ?? date, view: next.view ?? view });
  // A day chosen on the calendar brings its box into view, if it is off the screen.
  const pick = (d: string) => {
    go({ date: d, view: "month" });
    setTimeout(() => (panel.current as unknown as HTMLElement | null)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }), 80);
  };
  const listFrom = date.slice(0, 7) === today.slice(0, 7) ? today : `${date.slice(0, 7)}-01`;

  // Months the SGPC has not printed look empty, so say why.
  const span = view === "year" ? 4 : 7;
  const printed = jantriRange();
  const unprinted = view !== "agenda" && (date.slice(0, span) > printed.to.slice(0, span) || date.slice(0, span) < printed.from.slice(0, span));

  return (
    <Screen masthead>
      <View style={{ gap: SPACE.lg }}>
        <Toolbar date={date} view={view} today={today} onDate={(d) => go({ date: d })} onView={(v) => go({ view: v })} />
        {unprinted ? <OutsideJantri date={date} /> : null}
        {view === "year" ? (
          <YearView date={date} today={today} onSelect={pick} />
        ) : view === "agenda" ? (
          <DayList from={listFrom} days={92} today={today} title="" onSelect={pick} />
        ) : phone ? (
          <>
            <SmallMonth y={Number(date.slice(0, 4))} m={Number(date.slice(5, 7))} date={date} today={today} onSelect={(d) => go({ date: d })} cell={46} />
            <Key />
          </>
        ) : (
          <MonthGrid date={date} today={today} onSelect={pick} />
        )}
        {view === "month" ? (
          <View ref={panel} style={{ scrollMarginBottom: 20 } as object}>
            <DayPanel date={date} today={today} onDate={(d) => go({ date: d })} />
          </View>
        ) : null}
      </View>
      {phone && view === "month" ? <DayList from={listFrom === today ? addDays(today, 1) : listFrom} days={45} today={today} title={listFrom === today ? "Coming up" : undefined} onSelect={(d) => go({ date: d })} /> : null}
      <SavedDates today={today} />
      <AboutDates explain={params.why === "dates"} />
    </Screen>
  );
}
