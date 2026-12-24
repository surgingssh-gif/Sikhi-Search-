import { Image, View } from "react-native";
import { avatarSource } from "@/lib/avatars";
import { useTheme } from "@/theme/theme";
import { FONT } from "@/theme/tokens";
import { Text } from "./Text";

/** Six quiet colours: the mark, the wash behind it and text on that wash, for the light and dark page. */
const TINTS = [
  { mark: "#25466B", wash: "#E3EAF1", text: "#25466B", darkWash: "#1D2A3A", darkText: "#A9C4E4" },
  { mark: "#7E3038", wash: "#F3E4E3", text: "#7E3038", darkWash: "#36211F", darkText: "#E5AFA9" },
  { mark: "#6B7048", wash: "#E9EBDD", text: "#51562F", darkWash: "#282B1D", darkText: "#C5CB9F" },
  { mark: "#A5793A", wash: "#F5EAD7", text: "#7A5420", darkWash: "#33291A", darkText: "#E2BF8A" },
  { mark: "#5B4A5E", wash: "#ECE6EE", text: "#5B4A5E", darkWash: "#2C2530", darkText: "#CDB9D3" },
  { mark: "#3E5F5B", wash: "#E0EBE8", text: "#35524E", darkWash: "#1E2E2B", darkText: "#A6CCC5" },
] as const;

export function useTint(name: string) {
  const { dark } = useTheme();
  // A small hash that spreads similar names over all six colours.
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  const t = TINTS[((h ^ (h >>> 13)) >>> 0) % TINTS.length]!;
  return { mark: dark ? t.darkText : t.mark, wash: dark ? t.darkWash : t.wash, text: dark ? t.darkText : t.text };
}

/** Someone's chosen picture, or their first letter on a colour of their own. */
export function Avatar({ name, picture, size = 36 }: { name: string; picture?: string | null; size?: number }) {
  const t = useTint(name);
  const source = avatarSource(picture);
  if (source) return <Image source={source} accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.wash }} />;
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.wash, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: FONT.sansBold, fontSize: Math.round(size * 0.38), lineHeight: Math.round(size * 0.5), color: t.text }}>{([...name.replace(/^[^\p{L}\p{N}]+/u, "")][0] ?? "?").toUpperCase()}</Text>
    </View>
  );
}
