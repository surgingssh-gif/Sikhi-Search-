import { Ionicons } from "@expo/vector-icons";
import { Link, router, usePathname, type Href } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { localDate, useCalendar, useHukamnama } from "@/lib/api";
import { useMyProfile, useSession } from "@/lib/discussions";
import { joinHref } from "@/lib/signin";
import { discussionsEnabled } from "@/lib/supabase";
import { openingLines } from "@/lib/shabad";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";
import { Avatar } from "./Avatar";
import { Text } from "./Text";
import { Wordmark } from "./Wordmark";

/**
 * The phone's own frame: a slim bar with the name that stays at the top, a
 * menu that stays at the bottom, and the pieces the phone pages share. None
 * of it shows on wider screens, which keep the newspaper masthead.
 */

type IconName = keyof typeof Ionicons.glyphMap;

/** The page's side margin on a phone, which full-width strips and scrolling rows run through. */
export const EDGE = SPACE.xl - 4;

export const usePhone = () => useWindowDimensions().width < NARROW;

/** An icon over a word, the same in the top bar and the bottom menu. */
function IconWord({ icon, picture, label, active = false }: { icon?: IconName; picture?: ReactNode; label: string; active?: boolean }) {
  const { colors } = useTheme();
  const color = active ? colors.accentInk : colors.inkSoft;
  return (
    <View style={{ alignItems: "center", gap: 3 }}>
      {picture ?? <Ionicons name={icon} size={22} color={color} />}
      <Text numberOfLines={1} style={{ fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: 12, lineHeight: 15, color }}>{label}</Text>
    </View>
  );
}

/** Signed out: Sign in. Signed in: your picture, opening your profile. */
function PhoneAccount() {
  const { uid, ready } = useSession();
  const me = useMyProfile(uid);
  if (!ready || (uid && me.isPending)) return null;
  const mine = uid ? me.data : null;
  const [label, says] = !uid ? ["Sign in", "Sign in"] : mine ? ["Profile", "Your profile"] : ["Finish", "Finish sign-up"];
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={says} hitSlop={8} onPress={() => router.push(uid ? "/account" : joinHref(undefined, "in"))}>
      <IconWord icon="person-circle-outline" picture={mine ? <Avatar name={mine.display_name || mine.username} picture={mine.avatar_url} size={22} /> : undefined} label={label} />
    </Pressable>
  );
}

/** The bar at the top: the search, the name in the middle (with the date under it on Today), and signing in or your profile. */
export function PhoneTopBar({ heading, front }: { heading: boolean; front: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }}>
      <View style={{ height: 66, paddingHorizontal: EDGE, flexDirection: "row", alignItems: "center" }}>
        {/* Both sides are the same width, so the name is always in the middle. */}
        <View style={[styles.side, { alignItems: "flex-start" }]}>
          <Link href={"/week?find=1" as Href} asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Search past news" hitSlop={8}>
              <IconWord icon="search-outline" label="Search" />
            </Pressable>
          </Link>
        </View>
        <View style={{ flex: 1, minWidth: 0, alignItems: "center" }}>
          <Link href="/" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Sikhe, today" hitSlop={6}>
              <Wordmark size={31} tagline={false} heading={heading} />
            </Pressable>
          </Link>
          {front ? <DateLine /> : null}
        </View>
        <View style={[styles.side, { alignItems: "flex-end" }]}>{discussionsEnabled ? <PhoneAccount /> : null}</View>
      </View>
    </View>
  );
}

function DateLine() {
  const { data } = useCalendar(localDate(), 45);
  // The smallest phones get the short form, so the Sikh date still fits.
  const size = useWindowDimensions().width < 375 ? "short" : "long";
  const date = new Date().toLocaleDateString("en-US", { weekday: size, month: size, day: "numeric" });
  return (
    <Text variant="meta" color="inkFaint" numberOfLines={1} style={{ fontSize: 12, lineHeight: 15 }}>
      {date}
      {data?.today ? `  ·  ${data.today.label}` : ""}
    </Text>
  );
}

/** The Hukamnama's first line on a full-width strip, further down Today beside the Sikh calendar. */
export function HukamnamaStrip() {
  const { colors } = useTheme();
  const { data } = useHukamnama();
  const shabad = data?.shabads[0];
  const first = shabad ? openingLines(shabad.verses, 1)[0] : undefined;
  return (
    <Link href="/hukamnama" asChild>
      <Pressable accessibilityRole="link" accessibilityLabel="Read today's Hukamnama" style={{ marginHorizontal: -EDGE, paddingHorizontal: EDGE, paddingVertical: SPACE.md, backgroundColor: colors.sunken, flexDirection: "row", alignItems: "center", gap: SPACE.md }}>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, lineHeight: 17, color: colors.accentInk }}>
            Today&apos;s Hukamnama
            {shabad ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12.5, color: colors.inkFaint }}>{`  ·  Ang ${shabad.ang}`}</Text> : null}
          </Text>
          <Text variant="gurmukhi" numberOfLines={1} style={{ fontSize: 17, lineHeight: 28 }}>
            {first?.gurmukhi ?? "ਹੁਕਮਨਾਮਾ"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={colors.inkFaint} />
      </Pressable>
    </Link>
  );
}

// ——— The menu at the bottom ———

const starts = (...at: string[]) => (p: string) => at.some((a) => p === a || p.startsWith(`${a}/`));

const TABS: { label: string; icon: IconName; on: IconName; href: Href; match: (p: string) => boolean }[] = [
  { label: "Today", icon: "today-outline", on: "today", href: "/", match: (p) => p === "/" || starts("/issue")(p) },
  { label: "This Week", icon: "newspaper-outline", on: "newspaper", href: "/week" as Href, match: starts("/week") },
  { label: "Diaspora", icon: "earth-outline", on: "earth", href: "/diaspora", match: starts("/diaspora") },
  { label: "Discuss", icon: "chatbubbles-outline", on: "chatbubbles", href: "/discussions", match: starts("/discussions") },
];

const REST: { label: string; icon: IconName; href: Href; match: (p: string) => boolean }[] = [
  { label: "Punjab", icon: "location-outline", href: "/punjab", match: starts("/punjab") },
  { label: "History", icon: "time-outline", href: "/history", match: starts("/history", "/timeline", "/article") },
  { label: "Calendar", icon: "calendar-outline", href: "/calendar", match: starts("/calendar") },
  { label: "Today\u2019s Hukamnama", icon: "book-outline", href: "/hukamnama", match: starts("/hukamnama") },
  { label: "Settings", icon: "settings-outline", href: "/settings", match: starts("/settings") },
];

/** The menu that stays at the bottom of every page on a phone. More opens a list of the other pages above it. */
export function PhoneMenu() {
  const { colors, dark, setAppearance } = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  // Going anywhere closes the list, and so does Escape.
  useEffect(() => setOpen(false), [path, phone]);
  useEffect(() => {
    if (!open || Platform.OS !== "web") return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  if (!phone) return null;
  const elsewhere = REST.some((r) => r.match(path));
  const row = (label: string, icon: IconName, active = false) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.lg, paddingHorizontal: EDGE + 4, height: 50 }}>
      <Ionicons name={icon} size={20} color={active ? colors.accentInk : colors.inkSoft} />
      <Text style={{ flex: 1, fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: 16, lineHeight: 22, color: active ? colors.accentInk : colors.ink }}>{label}</Text>
    </View>
  );
  const line = { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line };
  return (
    <>
      {open ? (
        <View style={StyleSheet.absoluteFill}>
          <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close the menu" style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} />
          <View style={{ backgroundColor: colors.bg, paddingTop: SPACE.sm, paddingBottom: 62 + insets.bottom }}>
            {REST.map((r) => (
              <Link key={r.label} href={r.href} asChild>
                <Pressable accessibilityRole="link" onPress={() => setOpen(false)} style={line}>{row(r.label, r.icon, r.match(path))}</Pressable>
              </Link>
            ))}
            <Pressable accessibilityRole="button" onPress={() => setAppearance(dark ? "light" : "dark")}>{row(dark ? "Light mode" : "Dark mode", dark ? "sunny-outline" : "moon-outline")}</Pressable>
          </View>
        </View>
      ) : null}
      <View role="navigation" accessibilityLabel="Main menu" style={{ flexDirection: "row", backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingBottom: insets.bottom }}>
        {TABS.map((t) => {
          const active = !open && t.match(path);
          return (
            <Link key={t.label} href={t.href} asChild>
              <Pressable accessibilityRole="link" aria-current={active ? "page" : undefined} accessibilityLabel={t.label === "Discuss" ? "Discussions" : t.label} onPress={() => setOpen(false)} style={styles.tab}><IconWord icon={active ? t.on : t.icon} label={t.label} active={active} /></Pressable>
            </Link>
          );
        })}
        <Pressable accessibilityRole="button" aria-expanded={open} accessibilityLabel="More pages" onPress={() => setOpen(!open)} style={styles.tab}>
          <IconWord icon={open ? "close" : "menu"} label="More" active={open || elsewhere} />
        </Pressable>
      </View>
    </>
  );
}

// ——— Pieces the phone pages share ———

/** Choices in one row that scrolls sideways on a phone, rather than wrapping onto several lines. Wider screens wrap as before. */
export function ChoiceRow({ children, gap = SPACE.lg, rowGap, tabs = false }: { children: ReactNode; gap?: number; rowGap?: number; tabs?: boolean }) {
  const role = tabs ? ("tablist" as const) : undefined;
  if (!usePhone()) return <View accessibilityRole={role} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: gap, rowGap: rowGap ?? gap }}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -EDGE, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: EDGE }}>
      <View accessibilityRole={role} style={{ flexDirection: "row", alignItems: "center", gap }}>{children}</View>
    </ScrollView>
  );
}

/** Underlined tabs that switch what's beneath them, in a row that scrolls when there are many. */
export function PhoneTabs({ items, chosen, onChoose }: { items: { key: string; label: string }[]; chosen: string; onChoose: (key: string) => void }) {
  const { colors } = useTheme();
  const row = useRef<ScrollViewInstance>(null);
  const [places, setPlaces] = useState<Record<string, number>>({});
  const at = places[chosen];
  // The chosen tab is kept in view.
  useEffect(() => {
    if (at !== undefined) row.current?.scrollTo({ x: Math.max(0, at - 90), animated: false });
  }, [at]);
  return (
    <View style={{ marginHorizontal: -EDGE, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }}>
      <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: EDGE }}>
        <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: SPACE.lg + 2 }}>
          {items.map((t) => {
            const active = t.key === chosen;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                aria-selected={active}
                onPress={() => onChoose(t.key)}
                onLayout={(e) => { const x = e.nativeEvent.layout.x; setPlaces((p) => (p[t.key] === x ? p : { ...p, [t.key]: x })); }}
                style={{ height: 42, justifyContent: "center", borderBottomWidth: 2, borderBottomColor: active ? colors.ink : "transparent" }}
              >
                <Text style={{ fontFamily: active ? FONT.sansBold : FONT.sansMedium, fontSize: 14, lineHeight: 19, color: active ? colors.ink : colors.inkSoft }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  side: { width: 58 },
  tab: { flex: 1, height: 62, alignItems: "center", justifyContent: "center" },
});
