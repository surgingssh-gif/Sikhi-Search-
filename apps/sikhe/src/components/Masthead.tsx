import { Ionicons } from "@expo/vector-icons";
import { Link, usePathname, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { localDate, useCalendar } from "@/lib/api";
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
        <View key={c.city} style={[styles.clock, n > 0 && !(wrap && n === 2) && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line }]}>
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
 * The newspaper header on every section, kept to three lines: the date with
 * the time in four cities and the theme switch, the nameplate, and the sections.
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

  return (
    <View>
      <View style={styles.topbar}>
        {!narrow && (
          <Text variant="meta" color="inkSoft" style={{ fontFamily: FONT.sansMedium, flex: 1 }} numberOfLines={1}>
            {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            {ns ? <Text variant="meta" color="inkFaint">{`  ·  ${ns.label}`}</Text> : null}
          </Text>
        )}
        {!narrow && <WorldClocks />}
        <View style={[styles.topbarRight, narrow && { flex: 1, justifyContent: "flex-end" }]}>
          <Pill label={dark ? "Light mode" : "Dark mode"} onPress={() => setAppearance(dark ? "light" : "dark")} />
          <Pill icon="settings-outline" href="/settings" />
        </View>
      </View>
      {narrow && (
        <View style={{ alignItems: "center", marginTop: SPACE.sm, paddingHorizontal: SPACE.xl }}>
          <WorldClocks wrap />
        </View>
      )}

      {paper ? (
        <PaperNameplate label={ns?.label} />
      ) : (
        <View style={{ marginTop: narrow ? SPACE.md : 2, marginBottom: SPACE.sm }}>
          <Link href="/" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Sikhe, today">
              <Wordmark size={narrow ? 30 : 36} />
            </Pressable>
          </Link>
        </View>
      )}

      {narrow && (
        <Text variant="meta" color="inkSoft" style={{ textAlign: "center", marginBottom: SPACE.sm }} numberOfLines={1}>
          {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
          {ns ? `  ·  ${ns.label}` : ""}
        </Text>
      )}
      {/* The double rule under the nameplate. */}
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
                <Text variant="meta" color={active ? "ink" : "inkSoft"} style={{ fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: 11.5, letterSpacing: 0.4 }}>
                  {s.label}
                </Text>
              </Pressable>
            </Link>
          );
        })}
      </ScrollView>

    </View>
  );
}

/** A boxed note beside the nameplate, as a newspaper sets its "ears". */
function Ear({ children, align }: { children: React.ReactNode; align: "left" | "right" }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.ear, { borderColor: colors.ink, alignItems: align === "left" ? "flex-start" : "flex-end" }]}>
      {children}
    </View>
  );
}

/** The daily paper's nameplate: the logo, large, between its ears. */
function PaperNameplate({ label }: { label?: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const ears = width >= 900;
  const size = narrow ? 36 : ears ? 48 : 42;
  return (
    <View style={[styles.paperPlate, !ears && { justifyContent: "center" }, narrow && { marginTop: SPACE.md }]}>
      {ears && (
        <Ear align="left">
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: 13, lineHeight: 17, color: colors.ink }}>{"“All the news of the\nSikh kaum, every day.”"}</Text>
        </Ear>
      )}
      <Link href="/" asChild>
        <Pressable accessibilityRole="link" accessibilityLabel="Sikhe, today" style={{ flexShrink: 1 }}>
          <Wordmark size={size} />
        </Pressable>
      </Link>
      {ears && (
        <Ear align="right">
          <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold, textAlign: "right" }}>
            {label ?? "Today"}
          </Text>
          <Text variant="meta" color="inkSoft" style={{ textAlign: "right" }}>
            Written by AI from{"\n"}the day&apos;s reporting
          </Text>
        </Ear>
      )}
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
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.md },
  topbarRight: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  clocks: { flexDirection: "row", alignItems: "center" },
  clock: { flexDirection: "row", alignItems: "baseline", gap: 5, paddingHorizontal: 10 },
  clockCity: { fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, height: 29 },
  pillText: { fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.7, textTransform: "uppercase" },
  sectionsBar: { borderBottomWidth: 1, flexGrow: 0 },
  sections: { flexDirection: "row", gap: 22, paddingVertical: 4 },
  section: { paddingVertical: 6, borderBottomWidth: 2 },
  footer: { marginTop: SPACE.xxl },
  paperPlate: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.lg, marginBottom: SPACE.sm },
  ear: { width: 170, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 9, gap: 2 },
});
