import { Ionicons } from "@expo/vector-icons";
import { Link, router, usePathname, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { localDate, useCalendar, useHukamnama } from "@/lib/api";
import { englishOf, openingLines } from "@/lib/shabad";
import { useMyProfile, useSession } from "@/lib/discussions";
import { joinHref } from "@/lib/signin";
import { discussionsEnabled } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";
import { Avatar } from "./Avatar";
import { Text } from "./Text";
import { Wordmark } from "./Wordmark";

/** The sections, in the order the masthead lists them. */
export const SECTIONS: { href: Href; label: string; match: (path: string) => boolean }[] = [
  { href: "/", label: "Today", match: (p) => p === "/" },
  { href: "/week" as Href, label: "This Week", match: (p) => p.startsWith("/week") },
  { href: "/punjab", label: "Punjab", match: (p) => p.startsWith("/punjab") },
  { href: "/diaspora", label: "Diaspora", match: (p) => p.startsWith("/diaspora") },
  { href: "/discussions", label: "Discussions", match: (p) => p.startsWith("/discussions") },
  { href: "/history", label: "History", match: (p) => p.startsWith("/history") },
  { href: "/calendar", label: "Calendar", match: (p) => p.startsWith("/calendar") },
];

/** Pages reached from the foot of every page rather than the main row. */
export const MORE: { href: Href; label: string }[] = [
  { href: "/hukamnama", label: "Today\u2019s Hukamnama" },
  { href: "/settings", label: "Settings" },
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
          {`Today’s Hukamnama${shabad ? `  ·  Ang ${shabad.ang}` : ""}`}
        </Text>
        {first ? (
          <>
            <Text variant="gurmukhi" style={{ fontSize: 16, lineHeight: 26 }} numberOfLines={1}>
              {first.gurmukhi}
            </Text>
            <Text style={{ fontFamily: FONT.displayItalic, fontSize: 12.5, lineHeight: 17, color: colors.inkSoft }} numberOfLines={2}>
              {englishOf(first)}
            </Text>
          </>
        ) : (
          <Text style={{ fontFamily: FONT.displayItalic, fontSize: 12.5, color: colors.inkSoft }}>From Darbar Sahib, Amritsar</Text>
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

function Pill({ label, icon, onPress, href, filled, says }: { filled?: boolean; label?: string; says?: string; icon?: keyof typeof Ionicons.glyphMap; onPress?: () => void; href?: Href }) {
  const { colors } = useTheme();
  const body = (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={says ?? label ?? "Settings"} hitSlop={6} style={StyleSheet.flatten([styles.pill, { borderColor: filled ? colors.accent : colors.line, backgroundColor: filled ? colors.accent : "transparent" }])}>
      {icon && <Ionicons name={icon} size={13} color={colors.inkSoft} />}
      {label && (
        <Text variant="meta" color="inkSoft" style={[styles.pillText, filled && { color: colors.onAccent }]}>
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

/** Signed out: Sign in and Sign up. Signed in: your picture and name, opening your profile. */
function AccountButtons() {
  const { colors } = useTheme();
  const { uid, ready } = useSession();
  const me = useMyProfile(uid);
  if (!ready || (uid && me.isPending)) return null;
  if (!uid)
    return (
      <>
        <Pill label="Sign in" onPress={() => router.push(joinHref(undefined, "in"))} />
        <Pill label="Sign up" filled onPress={() => router.push(joinHref())} />
      </>
    );
  if (!me.data) return <Pill label="Finish sign-up" filled href="/account" />;
  return (
    <Link href="/account" asChild>
      <Pressable accessibilityRole="link" accessibilityLabel="Your profile" hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 27 }}>
        <Avatar name={me.data.display_name || me.data.username} picture={me.data.avatar_url} size={26} />
        <Text variant="meta" numberOfLines={1} style={{ fontFamily: FONT.sansBold, fontSize: 12.5, color: colors.ink, maxWidth: 130 }}>
          {me.data.display_name || me.data.username}
        </Text>
      </Pressable>
    </Link>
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

  if (narrow)
    return (
      <View>
        <PhoneTop path={path} paper={paper} sikhDate={ns?.label} />
        {path === "/" ? (
          <View style={[styles.earBox, { borderColor: colors.line, backgroundColor: colors.surface, marginTop: SPACE.lg }]}>
            <HukamnamaEar />
          </View>
        ) : null}
      </View>
    );

  return (
    <View>
      {/* The top bar: the time in four cities, and the buttons. */}
      <View style={[styles.topbar, { borderBottomColor: colors.line }]}>
          <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
            <WorldClocks />
            {ears && <View style={[styles.clock, { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line }]}>
              <Text variant="meta" color="inkFaint" style={styles.clockCity}>
                Sunrise, Amritsar
              </Text>
              <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold }}>
                {amritsarSunrise(now)}
              </Text>
            </View>}
          </View>
        <View style={styles.topbarRight}>
          <Pill label={dark ? "Light mode" : "Dark mode"} onPress={() => setAppearance(dark ? "light" : "dark")} />
          <Pill icon="settings-outline" href="/settings" />
          {discussionsEnabled && <AccountButtons />}
        </View>
      </View>

      {/* The nameplate between its ears: today's Hukamnama and what's next in the calendar. */}
      <View style={[styles.plate, !ears && { justifyContent: "center" }]}>
        {ears && (
          <View style={[styles.ear, styles.earBox, { borderColor: colors.line, backgroundColor: colors.surface }]}>
            <HukamnamaEar />
          </View>
        )}
        <View style={{ alignItems: "center", gap: 5 }}>
          <Link href="/" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Sikhe, today">
              <Wordmark size={paper ? 46 : 42} heading={path === "/" || paper} />
            </Pressable>
          </Link>
          <Text variant="meta" color="inkSoft" style={{ textAlign: "center", marginTop: 1, letterSpacing: 0.2 }}>
            {date}
            {ns ? <Text variant="meta" color="inkFaint">{`  ·  ${ns.label}`}</Text> : null}
          </Text>
        </View>
        {ears && (
          <View style={[styles.ear, styles.earBox, { borderColor: colors.line, backgroundColor: colors.surface }]}>
            <UpNext align="left" />
          </View>
        )}
      </View>

      {/* One double rule, then the sections. */}
      <View style={{ borderTopWidth: 2, borderColor: colors.rule }} />
      <Sections path={path} />
    </View>
  );
}

/** The row of sections, on screens wide enough for all of them. */
function Sections({ path }: { path: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sectionsBar, styles.sections, { borderBottomColor: colors.line }]}>
      {SECTIONS.map((s) => {
        const active = s.match(path);
        return (
          <Link key={s.label} href={s.href} asChild>
            <Pressable accessibilityRole="link" aria-current={active ? "page" : undefined} style={styles.section}>
              {(state) => {
                // Active: ink and a 2-point rule under it. Hover: ink, and a hairline that hints at the rule.
                const hovered = !active && !!(state as { hovered?: boolean }).hovered;
                return (
                  <View style={[styles.sectionInner, { borderBottomColor: active ? colors.ink : hovered ? colors.inkFaint : "transparent", borderBottomWidth: active ? 2 : 1, paddingBottom: active ? 6 : 7 }]}>
                    <Text variant="meta" color={active || hovered ? "ink" : "inkSoft"} style={{ fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: 13.5, letterSpacing: 0.2 }}>
                      {s.label}
                    </Text>
                  </View>
                );
              }}
            </Pressable>
          </Link>
        );
      })}
    </View>
  );
}

/** Signed out: Sign in. Signed in: your picture, opening your profile. */
function PhoneAccount() {
  const { colors } = useTheme();
  const { uid, ready } = useSession();
  const me = useMyProfile(uid);
  if (!ready || (uid && me.isPending)) return null;
  const mine = uid ? me.data : null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={!uid ? "Sign in" : mine ? "Your profile" : "Finish sign-up"} hitSlop={12} onPress={() => router.push(uid ? "/account" : joinHref(undefined, "in"))}>
      {mine ? <Avatar name={mine.display_name || mine.username} picture={mine.avatar_url} size={32} /> : <Text style={{ fontFamily: FONT.sansBold, fontSize: 14, lineHeight: 20, color: colors.accentInk }}>{uid ? "Finish" : "Sign in"}</Text>}
    </Pressable>
  );
}

/** How many sections a phone lists before More. */
const UP_FRONT = 4;

/**
 * The top of every page on a phone: one grey block, edge to edge, with the
 * name in the middle, the date, and five tabs that always fit. More opens the
 * other pages under the tabs.
 */
function PhoneTop({ path, paper, sikhDate }: { path: string; paper: boolean; sikhDate?: string }) {
  const { colors, dark, setAppearance } = useTheme();
  const insets = useSafeAreaInsets();
  const small = useWindowDimensions().width < 350;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const rest = [...SECTIONS.slice(UP_FRONT), ...MORE.map((m) => ({ ...m, match: (p: string) => p.startsWith(String(m.href)) }))];
  const date = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const tab = (label: string, active: boolean) => (
    <View style={{ height: 43, justifyContent: "center", borderBottomWidth: 2, borderBottomColor: active ? colors.ink : "transparent" }}>
      <Text style={{ fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: small ? 13.5 : 14.5, lineHeight: 20, color: active ? colors.ink : colors.inkSoft }}>{label}</Text>
    </View>
  );
  const row = (label: string, active = false) => (
    <View style={{ height: 46, justifyContent: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }}>
      <Text style={{ fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: 15, lineHeight: 21, color: active ? colors.accentInk : colors.ink }}>{label}</Text>
    </View>
  );
  return (
    // Out through the page's own margins, to the edges and the top of the screen.
    <View style={{ backgroundColor: colors.sunken, marginHorizontal: -(SPACE.xl - 4), marginTop: -(insets.top + SPACE.md), paddingTop: insets.top + SPACE.lg + 3, paddingHorizontal: SPACE.xl - 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={styles.phoneSide} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Link href="/" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Sikhe, today">
              <Wordmark size={42} tagline={false} heading={path === "/" || paper} />
            </Pressable>
          </Link>
        </View>
        <View style={[styles.phoneSide, { alignItems: "flex-end" }]}>{discussionsEnabled ? <PhoneAccount /> : null}</View>
      </View>
      <Text numberOfLines={1} style={{ textAlign: "center", fontFamily: FONT.sansMedium, fontSize: 12.5, lineHeight: 17, color: colors.inkFaint, marginTop: 4, marginBottom: 7 }}>
        {date}
        {sikhDate ? `  ·  ${sikhDate}` : ""}
      </Text>
      <View role="navigation" accessibilityLabel="Main menu">
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {SECTIONS.slice(0, UP_FRONT).map((s) => {
            const active = !open && s.match(path);
            return (
              <Link key={s.label} href={s.href} asChild>
                <Pressable accessibilityRole="link" aria-current={active ? "page" : undefined} hitSlop={6}>{tab(s.label, active)}</Pressable>
              </Link>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="More pages" aria-expanded={open} hitSlop={6} onPress={() => setOpen(!open)}>
            {tab(open ? "Close" : "More", open || rest.some((s) => s.match(path)))}
          </Pressable>
        </View>
        {open ? (
          <View style={{ paddingBottom: SPACE.xs }}>
            {rest.map((s) => (
              <Link key={s.label} href={s.href} asChild>
                <Pressable accessibilityRole="link" onPress={() => setOpen(false)}>{row(s.label, s.match(path))}</Pressable>
              </Link>
            ))}
            <Pressable accessibilityRole="button" onPress={() => setAppearance(dark ? "light" : "dark")}>{row(dark ? "Light mode" : "Dark mode")}</Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The foot of every section, under a double rule. On a phone the city clocks sit here rather than above the news. */
export function Footer() {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < NARROW;
  return (
    <View style={[styles.footer, { borderTopColor: colors.rule }]}>
      <View style={{ borderTopWidth: 2, borderColor: colors.rule, marginBottom: 14 }} />
      {narrow ? <View style={{ alignItems: "center", marginBottom: 14 }}><WorldClocks wrap /></View> : null}
      <Text variant="small" color="ink" style={{ fontFamily: FONT.displayItalic, textAlign: "center" }}>
        News, history and conversation for Sikhs everywhere.
      </Text>
      <Text variant="meta" color="inkFaint" style={{ textAlign: "center", marginTop: 6 }}>
        News written by AI from publishers’ reporting · Gurbani from BaniDB by Khalis Foundation · History from Wikipedia (CC BY-SA)
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: SPACE.lg, marginTop: SPACE.md, flexWrap: "wrap" }}>
        {MORE.map((m) => (
          <Link key={m.label} href={m.href} asChild>
            <Pressable accessibilityRole="link">
              <Text variant="meta" color="inkSoft" style={{ fontFamily: FONT.sansMedium, textDecorationLine: "underline" }}>{m.label}</Text>
            </Pressable>
          </Link>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.md, paddingBottom: SPACE.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  topbarRight: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  clocks: { flexDirection: "row", alignItems: "center" },
  plate: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.xl, paddingTop: 10, paddingBottom: 10 },
  ear: { flex: 1, maxWidth: 270 },
  earBox: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, alignSelf: "stretch", justifyContent: "center" },
  latest: { flexDirection: "row", alignItems: "center", gap: SPACE.md, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  latestTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 3 },
  clock: { flexDirection: "row", alignItems: "baseline", gap: 5, paddingHorizontal: 10 },
  clockCity: { fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.8, textTransform: "uppercase" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, paddingHorizontal: 10, height: 27 },
  pillText: { fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.7, textTransform: "uppercase" },
  sectionsBar: { borderBottomWidth: StyleSheet.hairlineWidth },
  sections: { flexDirection: "row", justifyContent: "center", gap: 30, paddingHorizontal: 2 },
  section: { paddingTop: 8 },
  sectionInner: { minHeight: 0 },
  phoneSide: { width: 62 },
  footer: { marginTop: SPACE.xxl },
});
