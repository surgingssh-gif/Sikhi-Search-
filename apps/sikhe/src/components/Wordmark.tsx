import { View } from "react-native";
import { useTheme } from "@/theme/theme";
import { FONT } from "@/theme/tokens";
import { Text } from "./Text";

/** Sikhe's one accent colour outside the link blue: the saffron under the seal. */
export const SAFFRON = "#C8681F";

/**
 * The seal: a rounded ink square with an italic "S" and a saffron bar along
 * its foot. On its own it is the app icon; beside the name it is the logo.
 * No religious symbols.
 */
export function Seal({ size = 40 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      accessible={false}
      style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: colors.ink, borderBottomWidth: Math.max(2, size * 0.08), borderBottomColor: SAFFRON, alignItems: "center", justifyContent: "center", overflow: "hidden" }}
    >
      <Text style={{ fontFamily: FONT.nameplateItalic, fontSize: size * 0.66, lineHeight: size * 0.8, color: colors.bg, marginTop: size * 0.02, marginRight: size * 0.03 }}>S</Text>
    </View>
  );
}

/** The logo: the seal beside "Sikhe" in bold serif, over a spaced tagline. */
export function Wordmark({ size = 28, tagline = true }: { size?: number; tagline?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: size * 0.32 }} accessibilityRole="header" accessibilityLabel="Sikhe">
      <Seal size={Math.round(size * (tagline ? 1.42 : 1.1))} />
      <View>
        <Text style={{ fontFamily: FONT.serifBold, fontSize: size, lineHeight: size * 1.08, letterSpacing: -0.02 * size, color: colors.ink }}>Sikhe</Text>
        {tagline && (
          <Text style={{ fontFamily: FONT.sansBold, fontSize: Math.max(8, size * 0.2), letterSpacing: size * 0.04, color: colors.inkSoft, marginTop: size * 0.04 }}>
            NEWS OF THE SIKH KAUM
          </Text>
        )}
      </View>
    </View>
  );
}
