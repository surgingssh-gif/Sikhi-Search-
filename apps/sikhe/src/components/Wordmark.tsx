import { View } from "react-native";
import { useTheme } from "@/theme/theme";
import { FONT } from "@/theme/tokens";
import { Text } from "./Text";

/**
 * The logo: "Sikhe." in the paper's bold headline serif, the full stop in the
 * link blue, over a spaced tagline. No religious symbols.
 */
export function Wordmark({ size = 28, tagline = true }: { size?: number; tagline?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center" }} accessibilityRole="header" accessibilityLabel="Sikhe">
      <Text style={{ fontFamily: FONT.display, fontSize: size, lineHeight: size * 1.12, letterSpacing: -0.02 * size, color: colors.ink }}>
        Sikhe<Text style={{ fontFamily: FONT.display, fontSize: size, color: colors.accent }}>.</Text>
      </Text>
      {tagline && (
        <Text style={{ fontFamily: FONT.sansBold, fontSize: Math.max(9, size * 0.22), letterSpacing: size * 0.075, color: colors.inkSoft, marginTop: 2 }}>
          NEWS OF THE SIKH KAUM
        </Text>
      )}
    </View>
  );
}
