import { View } from "react-native";
import { useTheme } from "@/theme/theme";
import { FONT } from "@/theme/tokens";
import { Text } from "./Text";

/** The sun and the water in the mark, from the illustrations' palette. */
export const SUN = "#E8A33C";
export const WATER = "#2A78D6";

/**
 * The mark: a low sun over water, as in the paper's sunlit illustrations.
 * On its own it is the app icon. No religious symbols.
 */
export function SunMark({ size = 34 }: { size?: number }) {
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: SUN, overflow: "hidden", justifyContent: "flex-end" }}>
      <View style={{ height: size * 0.26, backgroundColor: WATER }} />
    </View>
  );
}

/** The logo: the sun mark beside "sikhe" in the house serif, over a spaced tagline. */
export function Wordmark({ size = 28, tagline = true }: { size?: number; tagline?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center" }} accessibilityRole="header" accessibilityLabel="Sikhe">
      <View style={{ flexDirection: "row", alignItems: "center", gap: size * 0.26 }}>
        <SunMark size={Math.round(size * 0.68)} />
        <Text style={{ fontFamily: FONT.headline, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.03 * size, color: colors.ink }}>sikhe</Text>
      </View>
      {tagline && (
        <Text style={{ fontFamily: FONT.sansBold, fontSize: Math.max(9, size * 0.22), letterSpacing: size * 0.075, color: colors.inkSoft, marginTop: 2 }}>
          NEWS OF THE SIKH KAUM
        </Text>
      )}
    </View>
  );
}
