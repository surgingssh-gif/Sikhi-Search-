import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import { baniTitle, NITNEM_TIME, type BaniSummary } from "@/lib/gurbani";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";
import { Text } from "./Text";

/**
 * The Nitnem banis as soft cards, each with a watercolour flower: the time
 * of day it's read, its name in Gurmukhi and in English. The flowers were
 * painted for the app (scripts/paint-flowers.ts).
 */

const FLOWERS: Record<number, { image: number; tint: string }> = {
  2: { image: require("../../assets/flowers/japji.png"), tint: "#E9C85A" },
  4: { image: require("../../assets/flowers/jaap.png"), tint: "#EE9A3A" },
  6: { image: require("../../assets/flowers/savaiye.png"), tint: "#8DB06F" },
  9: { image: require("../../assets/flowers/chaupai.png"), tint: "#E0645A" },
  10: { image: require("../../assets/flowers/anand.png"), tint: "#E89AAE" },
  21: { image: require("../../assets/flowers/rehras.png"), tint: "#E58FAE" },
  23: { image: require("../../assets/flowers/sohila.png"), tint: "#8C86D6" },
};

/** "Amritvela" reads as morning on the card; "Before sleep" as night. */
const TIME: Record<string, string> = { Amritvela: "Morning", Evening: "Evening", "Before sleep": "Night" };

/** A colour with some transparency, so a tint works on the light and the dark page. */
const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}`;

function BaniCard({ bani, small }: { bani: BaniSummary; small: boolean }) {
  const { colors } = useTheme();
  const flower = FLOWERS[bani.baniId];
  const tint = flower?.tint ?? colors.accent;
  const time = TIME[NITNEM_TIME[bani.baniId] ?? ""] ?? NITNEM_TIME[bani.baniId];
  return (
    <Link href={`/bani/${bani.baniId}`} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={baniTitle(bani)} style={{ flex: 1 }}>
        {(state) => {
          const hovered = Boolean((state as { hovered?: boolean }).hovered);
          return (
            <View
              style={{
                flex: 1,
                minHeight: small ? 124 : 140,
                flexDirection: "row",
                alignItems: "center",
                borderRadius: 16,
                borderWidth: 1,
                borderColor: alpha(tint, hovered ? 0.55 : 0.3),
                backgroundColor: alpha(tint, hovered ? 0.13 : 0.08),
                paddingLeft: small ? SPACE.md : SPACE.xl,
                paddingRight: small ? 0 : SPACE.sm,
                overflow: "hidden",
              }}
            >
              <View style={{ flex: 1, gap: 4, paddingVertical: SPACE.lg }}>
                {time ? (
                  <Text style={{ fontFamily: FONT.sansMedium, fontSize: small ? 10 : 11, letterSpacing: small ? 1.2 : 1.6, color: colors.inkSoft, textTransform: "uppercase" }}>{time}</Text>
                ) : null}
                <Text style={{ fontFamily: FONT.gurmukhi, fontSize: small ? 16 : 21, lineHeight: small ? 26 : 34, color: colors.ink }}>{bani.gurmukhi}</Text>
                <Text style={{ fontFamily: FONT.sans, fontSize: small ? 12 : 13, color: colors.inkSoft }}>{baniTitle(bani)}</Text>
              </View>
              {flower && <Image source={flower.image} style={small ? { width: 54, height: 100 } : { width: 104, height: 136 }} contentFit="contain" accessibilityIgnoresInvertColors />}
            </View>
          );
        }}
      </Pressable>
    </Link>
  );
}

/** The Nitnem banis, two cards across, the first few shown and the rest behind "See more". */
export function NitnemCards({ banis, first = 4 }: { banis: BaniSummary[]; first?: number }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const per = 2;
  // On a phone the cards are narrow, so the type and the flower shrink.
  const small = width < 560;
  const shown = open ? banis : banis.slice(0, Math.max(first, per));
  const rows: BaniSummary[][] = [];
  for (let i = 0; i < shown.length; i += per) rows.push(shown.slice(i, i + per));
  const hidden = banis.length - shown.length;
  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ gap: SPACE.md }}>
      {width > 0 &&
        rows.map((row, r) => (
          <View key={r} style={{ flexDirection: "row", gap: SPACE.md }}>
            {row.map((b) => (
              <BaniCard key={b.baniId} bani={b} small={small} />
            ))}
            {Array.from({ length: per - row.length }, (_, n) => (
              <View key={`pad-${n}`} style={{ flex: 1 }} />
            ))}
          </View>
        ))}
      {(hidden > 0 || open) && (
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4 }}>
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 14, color: "#B5701C" }}>{open ? "See less" : `See more (${hidden})`}</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={15} color="#B5701C" />
        </Pressable>
      )}
    </View>
  );
}
