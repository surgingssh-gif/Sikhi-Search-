import { Ionicons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import type { ReactNode, Ref } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/theme";
import { FONT, PAGE_WIDTH, READING_WIDTH, SPACE } from "@/theme/tokens";
import { Footer, Masthead } from "./Masthead";
import { PhoneIntro, PhoneTopBar, usePhone } from "./Phone";
import { Text } from "./Text";

/**
 * A page: a large title, then a scrolling column that stays a readable width
 * on big screens. Pass `onRefresh` for pull to refresh, and `back` on a page
 * opened from a section. A section page passes `masthead`: it opens with the
 * newspaper masthead (on a phone, under a slim bar that stays put), its title
 * becomes a section head, and it ends with the footer.
 */
export function Screen({
  title,
  kicker,
  right,
  children,
  refreshing = false,
  onRefresh,
  back,
  scrollRef,
  masthead,
  paper,
  width,
  section = false,
}: {
  title?: string;
  /** A small line above the title, such as today's date. */
  kicker?: string;
  /** Something to show beside the title, such as a settings button. */
  right?: ReactNode;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  back?: boolean;
  scrollRef?: Ref<ScrollViewInstance>;
  masthead?: boolean;
  /** The daily paper's front page: the masthead gets the paper's own nameplate. */
  paper?: boolean;
  /** How wide the content gets. Section pages default to the full page width. */
  width?: number;
  /** The title only names the section; the page has its own heading below. */
  section?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const front = usePathname() === "/";
  const phone = usePhone() && !!masthead;
  const page = (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: phone ? (front ? SPACE.md : SPACE.lg) : insets.top + (masthead ? SPACE.md : SPACE.lg) }]}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}
    >
      {phone ? (front ? <View style={{ marginBottom: SPACE.lg }}><PhoneIntro /></View> : null) : masthead && (
        <View style={[styles.column, { maxWidth: PAGE_WIDTH, marginBottom: SPACE.lg }]}>
          <Masthead paper={paper} />
        </View>
      )}
      <View style={[styles.column, { maxWidth: width ?? (masthead ? PAGE_WIDTH : READING_WIDTH) }]}>
        {back && (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={10}
            style={styles.back}
          >
            <Ionicons name="chevron-back" size={22} color={colors.accentInk} />
            <Text variant="body" color="accentInk">
              Back
            </Text>
          </Pressable>
        )}
        {phone && title && !section ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text level={1} style={{ fontFamily: FONT.serifBold, fontSize: 28, lineHeight: 35, color: colors.ink }}>{title}</Text>
              {kicker && <Text style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20, color: colors.inkSoft }}>{kicker}</Text>}
            </View>
            {right}
          </View>
        ) : masthead && title ? (
          <View style={[styles.sectionHead, { borderTopColor: colors.rule }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="label" level={section ? undefined : 1}>
                {title}
              </Text>
              {kicker && <Text variant="meta">{kicker}</Text>}
            </View>
            {right}
          </View>
        ) : (title || kicker) && (
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              {kicker && <Text variant="label">{kicker}</Text>}
              {title && (
                <Text variant="display" level={1}>
                  {title}
                </Text>
              )}
            </View>
            {right}
          </View>
        )}
        {children}
      </View>
      {masthead && (
        <View style={[styles.column, { maxWidth: PAGE_WIDTH }]}>
          <Footer />
        </View>
      )}
    </ScrollView>
  );
  if (!phone) return page;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PhoneTopBar heading={front || !!paper} />
      {page}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACE.xl - 4, paddingBottom: SPACE.xxxl },
  column: { width: "100%", maxWidth: READING_WIDTH, alignSelf: "center", gap: SPACE.xl },
  back: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", marginLeft: -6, marginBottom: -SPACE.md },
  header: { flexDirection: "row", alignItems: "flex-end", gap: SPACE.md },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: SPACE.md, borderTopWidth: 2, paddingTop: 10 },
});
