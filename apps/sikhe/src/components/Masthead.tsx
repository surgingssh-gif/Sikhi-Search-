import { Ionicons } from "@expo/vector-icons";
import { Link, usePathname, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { localDate, useCalendar, useHukamnama, useNews } from "@/lib/api";
import { englishOf, openingLines } from "@/lib/shabad";
import { isTopNews, newest, openStory, timeAgo } from "@/lib/stories";
import { outletName } from "./StoryCard";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";
import { Text } from "./Text";
import { Wordmark } from "./Wordmark";

/** The sections, in the order the masthead lists them. */
export const SECTIONS: { href: Href; label: string; match: (path: string) => boolean }[] = [
  { href: "/", label: "Today", match: (p) => p === "/" },
  { href: "/news", label: "News", match: (p) => p.startsWith("/news") },
  { href: "/hukamnama", label: "Hukamnama", match: (p) => p.startsWith("/hukamnama") },
  { href: "/gurbani", label: "Gurbani", match: (p) => p.startsWith("/gurbani") },
  { href: "/history", label: "History", match: (p) => p.startsWith("/history") },
  { href: "/ask", label: "Ask", match: (p) => p.startsWith("/ask") },
  { href: "/calendar", label: "Calendar", match: (p) => p.startsWith("/calendar") },
  { href: "/map", label: "Story Map", match: (p) => p.startsWith("/map") },
];

/** Today's sunrise in Amritsar (31.63°N, 74.87°E, UTC+5:30), from the standard solar equations; good to a minute or two. */
export function amritsarSunrise(day = new Date()): string {
  const rad = Math.PI / 180;
  const start = Date.UTC(day.getUTCFullYear(), 0, 1);
  const n = Math.floor((Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()) - start) / 86_400_000) + 1;
  const g = ((2 * Math.PI) / 365) * (n - 1);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const lat = 31.634 * rad;
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl)) / rad;
  const minutes = Math.round(720 - 4 * (74.872 + ha) - eqtime + 330);
  const h = Math.floor(minutes / 60);
  return `${h > 12 ? h - 12 : h}:${String(minutes % 60).padStart(2, "0")} AM`;
}

/** Today's Hukamnama: its opening line and meaning, beside the nameplate. */
function HukamnamaEar() {
  const { colors } = useTheme();
  const { data } = useHukamnama();
  const shabad = data?.shabads[0];
  const first = shabad ? openingLines(shabad.verses, 1)[0] : undefined;
  return (
    <Link href="/hukamnama" asChild>
      <Pressable accessibilityRole="link" accessibilityLabel="Read today's Hukamnama" style={{ gap: 3 }}>
        <Text variant="label" color="accentInk" style={{ fontSize: 10 }}>
          Today&apos;s Hukamnama
        </Text>
        {first ? (
          <>
            <Text variant="gurmukhi" style={{ fontSize: 16, lineHeight: 26 }} numberOfLines={1}>
              {first.gurmukhi}
            </Text>
            <Text style={{ fontFamily: FONT.displayItalic, fontSize: 12.5, lineHeight: 17, color: colors.inkSoft }} numberOfLines={2}>
              {`${englishOf(first)}  ·  Ang ${shabad!.ang}`}
            </Text>
          </>
        ) : (
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: 12.5, color: colors.inkSoft }}>From Sri Darbar Sahib, Amritsar</Text>
        )}
      </Pressable>
    </Link>
  );
}

/** "In 11 days", "Tomorrow", "Today". */
const daysUntil = (date: string, today: string) => {
  const d = Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000);
  return d <= 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`;
};

/** The next day the Panth marks, from the Sikh calendar. */
function UpNext({ align = "right" }: { align?: "right" | "center" | "left" }) {
  const { colors } = useTheme();
  const today = localDate();
  const { data } = useCalendar(today, 120);
  const next = data?.events.find((e) => e.date >= today && e.major) ?? data?.events.find((e) => e.date >= today && e.category !== "sangrand");
  if (!next) return null;
  const when = new Date(`${next.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const a = { textAlign: align } as const;
  return (
    <Link href="/calendar" asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`Up next: ${next.en}`} style={{ gap: 3, alignItems: align === "right" ? "flex-end" : align === "left" ? "flex-start" : "center" }}>
        <Text variant="label" color="accentInk" style={[{ fontSize: 10 }, a]}>
          {`Up next  ·  ${daysUntil(next.date, today)}`}
        </Text>
        <Text style={[{ fontFamily: FONT.serifBold, fontSize: 14.5, lineHeight: 19, color: colors.ink }, a]} numberOfLines={2}>
          {next.en}
        </Text>
        <Text style={[{ fontFamily: FONT.displayItalic, fontSize: 12.5, lineHeight: 17, color: colors.inkSoft }, a]}>{`${when}  ·  ${next.ns}`}</Text>
      </Pressable>
    </Link>
  );
}

/** The newest story, in one line under the sections. */
function Latest() {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < NARROW;
  const { data } = useNews();
  const items = (data?.items ?? []).filter((i) => i.language === "en" && isTopNews(i));
  const item = newest(items.filter((i) => i.interest >= 2))[0] ?? newest(items)[0];
  if (!item) return null;
  return (
    <Pressable accessibilityRole="link" onPress={() => openStory(item)} style={StyleSheet.flatten([styles.latest, { borderBottomColor: colors.line }])}>
      {(state) => (
        <>
          <View style={[styles.latestTag, { backgroundColor: colors.danger }]}>
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.8, color: "#fff" }}>LATEST</Text>
          </View>
          <Text style={{ flex: 1, fontFamily: FONT.serifBold, fontSize: 14, lineHeight: 19, color: colors.ink, textDecorationLine: (state as { hovered?: boolean }).hovered ? "underline" : "none" }} numberOfLines={narrow ? 2 : 1}>
            {item.title}
          </Text>
          <Text variant="meta" color="inkFaint">{narrow ? timeAgo(item.publishedAt) : `${outletName(item.source)}  ·  ${timeAgo(item.publishedAt)}`}</Text>
        </>
      )}
    </Pressable>
  );
}

/** The cities whose time the top bar shows: Punjab on both sides of the border, and the two largest Sikh communities abroad. */
const CLOCKS = [
  { city: "Amritsar", zone: "Asia/Kolkata" },
  { city: "Lahore", zone: "Asia/Karachi" },
  { city: "London", zone: "Europe/London" },
  { city: "New York", zone: "America/New_York" },
];

/** The time now in each city, kept current. */
function WorldClocks({ wrap = false }: { wrap?: boolean }) {
  const { colors } = useTheme();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <View style={[styles.clocks, wrap && { flexWrap: "wrap", justifyContent: "center", rowGap: 4 }]} accessibilityLabel="The time in Amritsar, Lahore, London and New York">
      {CLOCKS.map((c, n) => (
        <View key={c.city} style={[styles.clock, n === 0 && !wrap && { paddingLeft: 0 }, n > 0 && !(wrap && n === 2) && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line }]}>
          <Text variant="meta" color="inkFaint" style={styles.clockCity}>
            {c.city}
          </Text>
          <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold }}>
            {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: c.zone })}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Pill({ label, icon, onPress, href }: { label?: string; icon?: keyof typeof Ionicons.glyphMap; onPress?: () => void; href?: Href }) {
  const { colors } = useTheme();
  const body = (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label ?? "Settings"} hitSlop={6} style={StyleSheet.flatten([styles.pill, { borderColor: colors.line }])}>
      {icon && <Ionicons name={icon} size={13} color={colors.inkSoft} />}
      {label && (
        <Text variant="meta" color="inkSoft" style={styles.pillText}>
          {label}
        </Text>
      )}
    </Pressable>
  );
  return href ? (
    <Link href={href} asChild>
      {body}
    </Link>
  ) : (
    body
  );
}

/**
 * The newspaper header on every section: a top bar with the time in four
 * cities and the theme switch; the nameplate between today's Hukamnama and
 * what's next in the Sikh calendar; the sections; and the latest headline.
 */
export function Masthead({ paper = false }: { paper?: boolean }) {
  const { colors, dark, setAppearance } = useTheme();
  const path = usePathname();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const today = localDate();
  const { data } = useCalendar(today, 45);
  const ns = data?.today;
  const now = new Date();
  const date = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const ears = width >= 900;

  return (
    <View>
      {/* The top bar: the time in four cities, and the buttons. */}
      <View style={[styles.topbar, { borderBottomColor: colors.line }]}>
        {!narrow && (
          <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
            <WorldClocks />
            <View style={[styles.clock, { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line }]}>
              <Text variant="meta" color="inkFaint" style={styles.clockCity}>
                Sunrise, Amritsar
              </Text>
              <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold }}>
                {amritsarSunrise(now)}
              </Text>
            </View>
          </View>
        )}
        <View style={[styles.topbarRight, narrow && { flex: 1, justifyContent: "flex-end" }]}>
          <Pill label={dark ? "Light mode" : "Dark mode"} onPress={() => setAppearance(dark ? "light" : "dark")} />
          <Pill icon="settings-outline" href="/settings" />
        </View>
      </View>

      {/* The nameplate between its ears: today's Hukamnama and what's next in the calendar. */}
      <View style={[styles.plate, !ears && { justifyContent: "center" }, narrow && { paddingTop: SPACE.lg }]}>
        {ears && (
          <View style={[styles.ear, styles.earBox, { borderColor: colors.line, backgroundColor: colors.surface }]}>
            <HukamnamaEar />
          </View>
        )}
        <View style={[{ alignItems: "center", gap: 6 }, narrow && { flex: 1 }]}>
          <Link href="/" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Sikhe, today">
              <Wordmark size={narrow ? 34 : paper ? 46 : 40} />
            </Pressable>
          </Link>
          <Text variant="meta" color="inkSoft" style={{ textAlign: "center", marginTop: 2 }}>
            {date}
            {ns ? <Text variant="meta" color="inkFaint">{`  ·  ${ns.label}`}</Text> : null}
          </Text>
          {narrow && (
            <View style={{ marginTop: SPACE.xs, gap: SPACE.sm, alignItems: "center", alignSelf: "stretch" }}>
              <WorldClocks wrap />
              <UpNext align="center" />
            </View>
          )}
        </View>
        {ears && (
          <View style={[styles.ear, styles.earBox, { borderColor: colors.line, backgroundColor: colors.surface }]}>
            <UpNext align="left" />
          </View>
        )}
      </View>

      {/* One double rule, then the sections. */}
      <View style={{ height: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.rule }} />
      <ScrollView
        horizontal
        scrollEnabled={narrow}
        showsHorizontalScrollIndicator={false}
        style={[styles.sectionsBar, { borderBottomColor: colors.line }]}
        contentContainerStyle={[styles.sections, !narrow && { flexGrow: 1, justifyContent: "center" }]}
      >
        {SECTIONS.map((s) => {
          const active = s.match(path);
          return (
            <Link key={s.label} href={s.href} asChild>
              <Pressable accessibilityRole="link" accessibilityState={{ selected: active }} style={StyleSheet.flatten([styles.section, { borderBottomColor: active ? colors.ink : "transparent" }])}>
                <Text variant="meta" color={active ? "ink" : "inkSoft"} style={{ fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: 12, letterSpacing: 0.3 }}>
                  {s.label}
                </Text>
              </Pressable>
            </Link>
          );
        })}
      </ScrollView>
      <Latest />
    </View>
  );
}

/** The foot of every section, under a double rule. */
export function Footer() {
  const { colors } = useTheme();
  return (
    <View style={[styles.footer, { borderTopColor: colors.rule }]}>
      <View style={{ height: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.rule, marginBottom: 14 }} />
      <Text variant="small" color="ink" style={{ fontFamily: FONT.displayItalic, textAlign: "center" }}>
        Sikhe is a learning guide, not a Granthi or a religious authority.
      </Text>
      <Text variant="meta" color="inkFaint" style={{ textAlign: "center", marginTop: 6 }}>
        News of the Sikh kaum · Gurbani from BaniDB by Khalis Foundation · History from Wikipedia (CC BY-SA) · News from its publishers
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.md, paddingBottom: SPACE.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  topbarRight: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  clocks: { flexDirection: "row", alignItems: "center" },
  plate: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: SPACE.lg },
  ear: { flex: 1, maxWidth: 300 },
  earBox: { borderWidth: 1, borderRadius: 6, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, alignSelf: "stretch", justifyContent: "center" },
  latest: { flexDirection: "row", alignItems: "center", gap: SPACE.md, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  latestTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 3 },
  clock: { flexDirection: "row", alignItems: "baseline", gap: 5, paddingHorizontal: 10 },
  clockCity: { fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, height: 29 },
  pillText: { fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.7, textTransform: "uppercase" },
  sectionsBar: { borderBottomWidth: 1, flexGrow: 0 },
  sections: { flexDirection: "row", gap: 22, paddingVertical: 4 },
  section: { paddingVertical: 6, borderBottomWidth: 2 },
  footer: { marginTop: SPACE.xxl },
});
