import { router } from "expo-router";
import { useWindowDimensions, View } from "react-native";
import { FlowerDivider, Garland } from "./Flowers";
import { ReaderOptions, SaveButton, ShabadMeta, VerseView } from "./Gurbani";
import { Text } from "./Text";
import { Button, ErrorState, Loading } from "./ui";
import { friendlyError, useHukamnama } from "@/lib/api";
import { useChats } from "@/lib/ask";
import { englishOf, openingLines, rahaoLines } from "@/lib/shabad";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";

/** "Monday, November 9" for BaniDB's YYYY-MM-DD date. */
function dayOf(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

/** The screen is wide enough for garlands to hang in the margins beside the Hukamnama. */
const GARLAND_WIDTH = 1080;

/**
 * Today's Hukamnama from Sri Darbar Sahib, in full, set in the middle of the
 * page on its own sheet, with marigold garlands hanging on either side and
 * sprays of marigolds dividing it, as flowers are hung for a gurpurab.
 * Short: only the Rahao di tuk, with a link to the whole Hukamnama (the Gurbani page).
 */
export function HukamnamaSheet({ short = false }: { short?: boolean }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW;
  const garlands = width >= GARLAND_WIDTH;
  const { data, error, isPending, refetch } = useHukamnama();
  const { start } = useChats();
  const shabads = data?.shabads ?? [];

  const hang = (side: "left" | "right") => {
    const edge = { position: "absolute" as const, top: -SPACE.xl };
    return (
      <>
        <Garland length={560} style={{ ...edge, [side]: 18 }} />
        <Garland length={380} scale={0.85} style={{ ...edge, [side]: 76 }} />
        <Garland length={240} scale={0.7} style={{ ...edge, [side]: 124 }} />
      </>
    );
  };

  return (
    <View style={{ alignItems: "center", paddingTop: garlands ? SPACE.md : 0 }}>
        {garlands && hang("left")}
        {garlands && hang("right")}
        <View
          style={{
            width: "100%",
            maxWidth: 760,
            backgroundColor: colors.surface,
            borderColor: colors.line,
            borderWidth: 1,
            borderRadius: 14,
            paddingHorizontal: narrow ? SPACE.lg : 56,
            paddingTop: narrow ? SPACE.xl : 44,
            paddingBottom: narrow ? SPACE.xl : 40,
            gap: SPACE.xl,
          }}
        >
          <View style={{ alignItems: "center", gap: 8 }}>
            <Text variant="label" color="accentInk" style={{ letterSpacing: 2.4 }}>
              {"Today's Hukamnama"}
            </Text>
            <Text style={{ fontFamily: FONT.serif, fontSize: narrow ? 15 : 17, color: colors.inkSoft, textAlign: "center" }}>
              {["Sri Darbar Sahib, Amritsar", data ? dayOf(data.date) : null].filter(Boolean).join("  ·  ")}
            </Text>
          </View>
          <FlowerDivider width={narrow ? 200 : 280} />

          {isPending ? (
            <Loading />
          ) : error || !shabads.length ? (
            <ErrorState message={error ? friendlyError(error) : "Today's Hukamnama hasn't been published yet."} onRetry={() => refetch()} />
          ) : (
            <>
              {shabads.map((shabad) => (
                <View key={shabad.shabadId} style={{ gap: SPACE.xl }}>
                  {(short ? rahaoLines(shabad.verses) : shabad.verses).map((v) => (
                    <VerseView key={v.verseId} verse={v} center />
                  ))}
                  <FlowerDivider width={narrow ? 160 : 220} />
                  <View style={{ alignItems: "center", gap: SPACE.md }}>
                    <ShabadMeta shabad={shabad} center />
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, justifyContent: "center", alignItems: "center" }}>
                      {short && <Button label="Read the full Hukamnama" icon="book-outline" onPress={() => router.push("/hukamnama")} />}
                      <Button
                        kind={short ? "quiet" : undefined}
                        label="Ask about this Hukamnama"
                        icon="chatbubble-ellipses-outline"
                        onPress={() => {
                          const id = start({ shabadId: shabad.shabadId, subject: englishOf(openingLines(shabad.verses, 1)[0] ?? shabad.verses[0]!) });
                          router.push({ pathname: "/chat/[id]", params: { id } });
                        }}
                      />
                      {!short && <Button label={`Read Ang ${shabad.ang}`} kind="quiet" icon="book-outline" onPress={() => router.push(`/ang/${shabad.ang}`)} />}
                      <SaveButton shabad={shabad} />
                    </View>
                  </View>
                </View>
              ))}
              {!short && <ReaderOptions center />}
              <Text variant="meta" color="inkFaint" style={{ fontSize: 11, textAlign: "center" }}>
                {data.attribution}
              </Text>
            </>
          )}
        </View>
    </View>
  );
}
