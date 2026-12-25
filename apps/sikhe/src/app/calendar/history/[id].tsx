import { Link, router, useLocalSearchParams, type Href } from "expo-router";
import { Image, Linking, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Head, historyIcs, nextOccurrence, wiki } from "@/components/CalendarExplorer";
import { PageBar, PageDiscussion, TextAction } from "@/components/Discussions";
import { eventKey, type PageRef } from "@/lib/pages";
import { articleHref } from "@/components/Magazine";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { localDate } from "@/lib/api";
import { ERAS, eraOf, keywords, longDay, OBSERVED_AS, openGoogle, saveIcs, singleIcs, useArchive, type ArchiveEntry } from "@/lib/calendar-explorer";
import { useArticle, WHY_DATES_DIFFER } from "@/lib/history";
import { external } from "@/lib/external";
import { useSavedDates } from "@/lib/saved-dates";
import { HISTORY_EVENTS } from "@ask-sikhi/core/history";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

/** One dated event in Sikh history, at /calendar/history/<id>. */
export default function HistoryEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 900;
  const today = localDate();
  const event = HISTORY_EVENTS.find((e) => e.id === id);
  const pictured = event && !event.tags.some((t) => t === "shaheedi" || t === "1984");
  const { data } = useArticle(pictured ? event.wiki : "");
  const archive = useArchive("0000-01-01", "9999-12-31");
  const { isSaved, toggle } = useSavedDates();

  if (!event) {
    return (
      <Screen masthead title="Sikh calendar">
        <Text variant="body">That event isn't in Sikhe's history database.</Text>
        <Link href="/calendar">
          <Text variant="small" color="accentInk">Back to the calendar</Text>
        </Link>
      </Screen>
    );
  }

  const era = ERAS.find((e) => e.id === eraOf(event.date))!;
  const related = (event.related ?? []).map((r) => HISTORY_EVENTS.find((e) => e.id === r)).filter((e): e is (typeof HISTORY_EVENTS)[number] => !!e);
  const sameDay = HISTORY_EVENTS.filter((e) => e.id !== event.id && e.date.slice(5) === event.date.slice(5));
  const next = nextOccurrence({ key: `hist:${event.id}`, title: "", date: event.date, kind: "history" }, today)!;
  const differs = !!OBSERVED_AS[event.id] && next.slice(5) !== event.date.slice(5);
  // A day that slips into January still counts from the year before.
  const years = Math.round((Date.parse(next) - Date.parse(event.date)) / (365.2425 * 86_400_000));
  // Sikhe reporting that names it: two or more of its meaningful title words, or one of its people.
  const k = keywords(`${event.title} ${(event.people ?? []).join(" ")}`);
  const reporting: ArchiveEntry[] = archive.entries.filter((e) => {
    const words = keywords(`${e.headline} ${e.dek}`);
    let n = 0;
    for (const w of k) if (words.has(w)) n++;
    return n >= 2;
  }).slice(0, 8);
  const ics = historyIcs(event, next);
  const key = `hist:${event.id}`;
  const page: PageRef = { key: eventKey(event.id), title: event.title, kicker: "History" };

  return (
    <Screen masthead section title="Sikh history" kicker={era.name}>
      <View style={{ flexDirection: wide ? "row" : "column", gap: 40 }}>
        <View style={{ flex: 1.6, gap: SPACE.lg }}>
          <View style={{ gap: SPACE.sm }}>
            <Text style={{ fontFamily: FONT.display, fontSize: wide ? 64 : 44, lineHeight: wide ? 66 : 48, letterSpacing: -1.5, color: colors.accentInk }}>{event.date.slice(0, 4)}</Text>
            <Text style={{ fontFamily: FONT.headline, fontSize: wide ? 32 : 25, lineHeight: wide ? 38 : 31, color: colors.ink }} level={1}>
              {event.title}
            </Text>
            <Text variant="meta" color="inkSoft">
              {longDay(event.date)} (Gregorian) · {era.name}
            </Text>
          </View>
          <PageBar page={page} />
          <Text style={{ fontFamily: FONT.serif, fontSize: 18, lineHeight: 28, color: colors.ink }}>{event.summary}</Text>
          {event.significance && (
            <View style={{ borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: SPACE.md }}>
              <Text variant="label" color="inkFaint">Why it matters</Text>
              <Text variant="body">{event.significance}</Text>
            </View>
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.xl }}>
            {event.people?.length ? (
              <View style={{ gap: 2 }}>
                <Text variant="label" color="inkFaint">People</Text>
                <Text variant="small">{event.people.join(", ")}</Text>
              </View>
            ) : null}
            {event.places?.length ? (
              <View style={{ gap: 2 }}>
                <Text variant="label" color="inkFaint">Places</Text>
                <Text variant="small">{event.places.join(", ")}</Text>
              </View>
            ) : null}
            <View style={{ gap: 2 }}>
              <Text variant="label" color="inkFaint">Category</Text>
              <Text variant="small">{event.tags.join(", ")}</Text>
            </View>
          </View>
          <View style={{ gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.sm }}>
            <Text variant="label" color="inkFaint">Source</Text>
            <Text variant="small" color="accentInk" {...external(wiki(event.wiki))}>{`“${event.wiki}”, Wikipedia ›`}</Text>
            <Text variant="meta" color="inkFaint">The date was checked against this source before it was added. Dates are Gregorian; where an observance is kept on a lunar date, the calendar shows it separately.</Text>
          </View>

          <PageDiscussion page={page} />

          {reporting.length > 0 && (
            <View style={{ gap: SPACE.sm }}>
              <Head title="In Sikhe's reporting" note="Stories Sikhe published that mention this; listed by the day they were published" />
              {reporting.map((e) => (
                <Pressable key={e.headline} onPress={() => (e.slug ? router.push(articleHref(e.published, e.slug)) : e.source && Linking.openURL(e.source.url))} accessibilityRole="link">
                  <Text variant="small">
                    <Text variant="meta" color="inkFaint">{longDay(e.published, false)} · </Text>
                    {e.headline}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={{ flex: 1, gap: SPACE.lg }}>
          {data?.article.image && (
            <View style={{ gap: 4 }}>
              <Image source={{ uri: data.article.image }} style={{ width: "100%", aspectRatio: 4 / 3, backgroundColor: colors.sunken }} resizeMode="cover" accessibilityLabel={`Image from the Wikipedia article on ${event.wiki}`} />
              <Text variant="meta" color="inkFaint">From the Wikipedia article “{event.wiki}”: an archival or contextual image, not necessarily of the event itself. See the article for its licence.</Text>
            </View>
          )}
          <View style={{ gap: 4 }}>
            <Head title="Anniversary" />
            <Text variant="small">
              {years} years on {longDay(next)}{OBSERVED_AS[event.id] ? ", the day the SGPC calendar marks it" : ""}.
            </Text>
            {differs ? (
              <Text variant="small" color="inkSoft">
                The historical date is {longDay(event.date, false)}.{" "}
                <Link href={WHY_DATES_DIFFER}>
                  <Text variant="small" color="accentInk">Why dates differ ›</Text>
                </Link>
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.md }}>
              <TextAction label={isSaved(key) ? "Date saved ✓" : "Save the date"} active={isSaved(key)} onPress={() => toggle({ key, title: event.title, date: event.date, kind: "history" })} />
              <TextAction label="Google Calendar" onPress={() => openGoogle({ date: ics.date, title: ics.title, description: ics.description })} />
              <TextAction label="Apple / Outlook (.ics)" onPress={() => saveIcs(`${event.id}.ics`, singleIcs(ics))} />
            </View>
            <Link href={`/calendar?date=${event.date}` as Href}>
              <Text variant="small" color="accentInk">See {longDay(event.date, false)} in the calendar ›</Text>
            </Link>
          </View>
          {related.length > 0 && (
            <View style={{ gap: SPACE.sm }}>
              <Head title="Related events" />
              {related.map((r) => (
                <Link key={r.id} href={`/calendar/history/${r.id}` as Href}>
                  <Text variant="small">
                    <Text variant="meta" color="accentInk">{r.date.slice(0, 4)} </Text>
                    {r.title}
                  </Text>
                </Link>
              ))}
            </View>
          )}
          {sameDay.length > 0 && (
            <View style={{ gap: SPACE.sm }}>
              <Head title="Also on this date" />
              {sameDay.map((r) => (
                <Link key={r.id} href={`/calendar/history/${r.id}` as Href}>
                  <Text variant="small">
                    <Text variant="meta" color="accentInk">{r.date.slice(0, 4)} </Text>
                    {r.title}
                  </Text>
                </Link>
              ))}
            </View>
          )}
        </View>
      </View>
    </Screen>
  );
}
