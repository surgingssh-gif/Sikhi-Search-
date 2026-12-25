import { Link, type Href } from "expo-router";
import { View } from "react-native";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { usePageTitle } from "@/lib/page-title";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

const WAYS: { href: Href; label: string; note: string }[] = [
  { href: "/", label: "Today", note: "The day's news of the Sikh kaum" },
  { href: "/week" as Href, label: "Search", note: "Look for a story, a person or a place in past news" },
  { href: "/hukamnama", label: "Today's Hukamnama", note: "From Sri Darbar Sahib, Amritsar" },
];

/** Any address that isn't a page. */
export default function NotFoundScreen() {
  const { colors } = useTheme();
  usePageTitle("Page not found");
  return (
    <Screen masthead>
      <View style={{ maxWidth: 620, width: "100%", alignSelf: "center", gap: SPACE.xl, paddingVertical: SPACE.xl }}>
        <View style={{ gap: SPACE.sm }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.display, fontSize: 30, lineHeight: 38, letterSpacing: -0.3 }}>
            We can't find that page
          </Text>
          <Text color="inkSoft">The link may be old or mistyped. Here is where to go from here.</Text>
        </View>
        <View style={{ borderTopWidth: 2, borderTopColor: colors.rule }}>
          {WAYS.map((w) => (
            <Link key={w.label} href={w.href} style={{ borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: SPACE.lg }}>
              <View style={{ gap: 3 }}>
                <Text style={{ fontFamily: FONT.headline, fontSize: 20, lineHeight: 26, color: colors.accentInk }}>{w.label} ›</Text>
                <Text variant="small">{w.note}</Text>
              </View>
            </Link>
          ))}
        </View>
      </View>
    </Screen>
  );
}
