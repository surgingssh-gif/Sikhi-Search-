import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Link, router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Composer } from "@/components/Chat";
import { PageBar } from "@/components/Discussions";
import { Screen } from "@/components/Screen";
import { SearchBox, useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { Button, Card, Chip, Divider, ErrorState, Loading } from "@/components/ui";
import { friendlyError, useHukamnama } from "@/lib/api";
import { useAskAvailable, useChats } from "@/lib/ask";
import { guessMode, LAST_ANG, useGurbaniSearch, type GurbaniSearchMode, type SearchHit } from "@/lib/gurbani";
import { englishOf, rahaoLines, shabadPage } from "@/lib/shabad";
import { useTheme } from "@/theme/theme";
import { FONT, NARROW, SPACE } from "@/theme/tokens";

const MODES: { id: GurbaniSearchMode; label: string; hint: string }[] = [
  { id: "first-letters", label: "First letters", hint: "The first letter of each word, in Gurmukhi or Gurbani Akhar keys: skmk finds ਸਭ ਕੀਮਤਿ ਮਿਲਿ ਕੀਮਤਿ." },
  { id: "words", label: "Gurmukhi words", hint: "Whole words in Gurmukhi, such as ਸਤਿ ਨਾਮੁ." },
  { id: "meaning", label: "English meaning", hint: "Words from the English translation, such as peace of mind." },
];

/** A row that opens a page: title, a line under it and a chevron. */
function LinkRow({ href, title, subtitle, gurmukhi }: { href: Href; title: string; subtitle?: string; gurmukhi?: string }) {
  const { colors } = useTheme();
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" style={styles.linkRow}>
        <View style={{ flex: 1, gap: 2 }}>
          {gurmukhi && <Text style={{ fontFamily: FONT.gurmukhi, fontSize: 18, lineHeight: 30, color: colors.ink }}>{gurmukhi}</Text>}
          <Text variant={gurmukhi ? "meta" : "body"} color={gurmukhi ? "inkSoft" : "ink"}>
            {title}
          </Text>
          {subtitle && <Text variant="meta">{subtitle}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} />
      </Pressable>
    </Link>
  );
}

function SearchResults({ query, mode }: { query: string; mode: GurbaniSearchMode }) {
  const { data, error, isPending, isFetching, refetch } = useGurbaniSearch(query, mode);
  const ang = /^\d{1,4}$/.test(query.trim()) ? Number(query.trim()) : null;
  return (
    <View style={{ gap: SPACE.md }}>
      {ang !== null && ang >= 1 && ang <= LAST_ANG && (
        <Card>
          <LinkRow href={`/ang/${ang}`} title={`Go to Ang ${ang}`} subtitle="Sri Guru Granth Sahib Ji" />
        </Card>
      )}
      {ang === null &&
        (isPending ? (
          <Loading />
        ) : error ? (
          <ErrorState message={friendlyError(error)} onRetry={() => refetch()} />
        ) : !data.hits.length ? (
          <Text variant="small">Nothing found. Try another search type below the box.</Text>
        ) : (
          <>
            <Text variant="meta">
              {data.totalResults} {data.totalResults === 1 ? "line" : "lines"}
              {data.totalResults > data.hits.length ? `, showing the first ${data.hits.length}` : ""}
              {isFetching ? " · searching…" : ""}
            </Text>
            <Card>
              {data.hits.map((hit, n) => (
                <View key={hit.verse.verseId} style={{ gap: SPACE.md }}>
                  {n > 0 && <Divider />}
                  <SearchHitRow hit={hit} />
                </View>
              ))}
            </Card>
          </>
        ))}
    </View>
  );
}

function SearchHitRow({ hit }: { hit: SearchHit }) {
  const { colors } = useTheme();
  return (
    <Link href={{ pathname: "/shabad/[id]", params: { id: String(hit.verse.shabadId), verse: String(hit.verse.verseId) } }} asChild>
      <Pressable accessibilityRole="link" style={{ gap: 4 }}>
        <Text style={{ fontFamily: FONT.gurmukhi, fontSize: 20, lineHeight: 34, color: colors.ink }}>{hit.verse.gurmukhi}</Text>
        <Text variant="small">{englishOf(hit.verse)}</Text>
        <Text variant="meta">{[hit.source.english, `Ang ${hit.verse.ang}`, hit.writer?.english].filter(Boolean).join(" · ")}</Text>
      </Pressable>
    </Link>
  );
}

/**
 * The Gurbani page's warmth: saffron, as a soft wash over the page's own
 * background so it reads warm in light and dark alike.
 */
const SAFFRON = "#D9892B";
const wash = (a: number) => `${SAFFRON}${Math.round(a * 255).toString(16).padStart(2, "0")}`;
function useWarm() {
  const { dark } = useTheme();
  return {
    /** Labels and links: a deep saffron on the light page, a light one on the dark. */
    ink: dark ? "#EAB16A" : "#A35A12",
    card: { backgroundColor: wash(dark ? 0.1 : 0.09), borderColor: wash(dark ? 0.3 : 0.32), borderWidth: 1, borderRadius: 16, padding: SPACE.xl },
    soft: { backgroundColor: wash(dark ? 0.05 : 0.045), borderColor: wash(dark ? 0.2 : 0.22), borderWidth: 1, borderRadius: 16, padding: SPACE.xl },
    pill: { backgroundColor: wash(dark ? 0.16 : 0.16), borderRadius: 999 },
  };
}

/** Watercolour flowers painted for the app (scripts/paint-flowers.ts), one at the edge of each card. */
const FLOWER = {
  marigold: require("../../../assets/flowers/jaap.png"),
  lotus: require("../../../assets/flowers/rehras.png"),
};

/** A flower standing at the bottom right of a card, behind nothing and in no one's way. */
function CardFlower({ source, narrow }: { source: number; narrow: boolean }) {
  const h = narrow ? 78 : 118;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", right: narrow ? 8 : 12, bottom: narrow ? 4 : 6, opacity: 0.92 }}>
      <Image source={source} style={{ width: (h * 2) / 3, height: h }} contentFit="contain" />
    </View>
  );
}

/** "Thursday, December 3" for BaniDB's YYYY-MM-DD date. */
function dayOf(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

/** Today's Hukamnama in brief: the Rahao di tuk and its meaning, the whole shabad a tap away, and a chat about it. */
function TodaysHukamnama() {
  const { colors } = useTheme();
  const warm = useWarm();
  const narrow = useWindowDimensions().width < NARROW;
  const { data, error, isPending, refetch } = useHukamnama();
  const { start } = useChats();
  const shabad = data?.shabads[0];
  return (
    <View style={[warm.card, { gap: SPACE.lg, flex: 1, overflow: "hidden", paddingRight: narrow ? SPACE.xl : 100 }]}>
      <CardFlower source={FLOWER.marigold} narrow={narrow} />
      <View style={{ gap: 4 }}>
        <Text variant="label" style={{ color: warm.ink, letterSpacing: 1.6 }}>
          {"Today's Hukamnama"}
        </Text>
        <Text variant="meta">{["Sri Darbar Sahib, Amritsar", data ? dayOf(data.date) : null, shabad ? `Ang ${shabad.ang}` : null].filter(Boolean).join(" · ")}</Text>
      </View>
      {isPending ? (
        <Loading />
      ) : error || !shabad ? (
        <ErrorState message={error ? friendlyError(error) : "Today's Hukamnama hasn't been published yet."} onRetry={() => refetch()} />
      ) : (
        <>
          <View style={{ gap: SPACE.sm }}>
            {rahaoLines(shabad.verses).map((v) => (
              <View key={v.verseId} style={{ gap: SPACE.xs }}>
                <Text style={{ fontFamily: FONT.gurmukhi, fontSize: 24, lineHeight: 40, color: colors.ink }}>{v.gurmukhi}</Text>
                <Text style={{ fontFamily: FONT.serif, fontSize: 17, lineHeight: 26, color: colors.inkSoft }}>{englishOf(v)}</Text>
              </View>
            ))}
            <Text variant="meta">{[shabad.raag?.english, shabad.writer?.english].filter(Boolean).join(" · ")}</Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, paddingRight: narrow ? 56 : 0 }}>
            <Button label="Read the full Hukamnama" icon="book-outline" onPress={() => router.push({ pathname: "/shabad/[id]", params: { id: String(shabad.shabadId) } })} />
            <Button
              label="Ask about it"
              kind="quiet"
              icon="chatbubble-ellipses-outline"
              onPress={() => {
                const id = start({ shabadId: shabad.shabadId, subject: englishOf(rahaoLines(shabad.verses)[0]!) });
                router.push({ pathname: "/chat/[id]", params: { id } });
              }}
            />
          </View>
          <PageBar page={shabadPage(shabad)} />
        </>
      )}
    </View>
  );
}

const GURBANI_STARTERS = ["What does Hukam mean in Gurbani?", "What does Gurbani say about ego?", "What is Naam Simran?"];

/** Discuss Gurbani with the AI: a box and a few questions to start from, in the same orange box as the Hukamnama. */
function AskAboutGurbani() {
  const warm = useWarm();
  const narrow = useWindowDimensions().width < NARROW;
  const { start } = useChats();
  const { data: health } = useAskAvailable();
  const ask = (question: string) => {
    const id = start(undefined, question);
    router.push({ pathname: "/chat/[id]", params: { id } });
  };
  return (
    <View style={[warm.card, { gap: SPACE.md, flex: 1, overflow: "hidden", paddingRight: narrow ? SPACE.xl : 120 }]}>
      <CardFlower source={FLOWER.lotus} narrow={narrow} />
      <View style={{ gap: 4 }}>
        <Text variant="label" style={{ color: warm.ink, letterSpacing: 1.6 }}>
          Discuss Gurbani with AI
        </Text>
        <Text variant="meta">A line you read, a word you don't know, an idea. Every quote comes from BaniDB.</Text>
      </View>
      {health && !health.ai ? (
        <Text variant="small">Asking isn't available right now.</Text>
      ) : (
        <>
          <Composer onSend={ask} placeholder="Ask a question about Gurbani" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, paddingRight: narrow ? 56 : 0 }}>
            {GURBANI_STARTERS.map((q) => (
              <Pressable key={q} onPress={() => ask(q)} accessibilityRole="button" style={[warm.pill, { paddingHorizontal: SPACE.md, paddingVertical: 7 }]}>
                <Text variant="small" color="ink">
                  {q}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/** Look up any shabad and read it with its meaning. On a wide page the results scroll inside the card. */
function Translations({ query, setQuery, wide }: { query: string; setQuery: (q: string) => void; wide: boolean }) {
  const warm = useWarm();
  const [chosenMode, setChosenMode] = useState<GurbaniSearchMode | null>(null);
  const settled = useDebounced(query);
  const mode = chosenMode ?? guessMode(query);
  const searching = query.trim().length >= 1;
  const results = searching ? <SearchResults query={settled} mode={mode} /> : null;
  return (
    <View style={[warm.soft, { gap: SPACE.md, flex: 1 }]}>
      <View style={{ gap: 4 }}>
        <Text variant="label" style={{ color: warm.ink, letterSpacing: 1.6 }}>
          Translations
        </Text>
        <Text variant="meta">Find any shabad in Sri Guru Granth Sahib Ji and read it with its meaning.</Text>
      </View>
      <SearchBox value={query} onChange={setQuery} placeholder="First letters, words, or an Ang" label="Look up a shabad" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
        {MODES.map((m) => (
          <Chip key={m.id} label={m.label} active={m.id === mode} onPress={() => setChosenMode(m.id)} />
        ))}
      </View>
      <Text variant="meta">{MODES.find((m) => m.id === mode)!.hint}</Text>
      {results && (wide ? <ScrollView style={{ maxHeight: 420 }}>{results}</ScrollView> : results)}
    </View>
  );
}

/**
 * The Gurbani page does three things: today's Hukamnama in brief, looking up
 * any shabad with its translation beside it, and asking the AI about Gurbani below.
 */
export default function GurbaniScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [query, setQuery] = useState("");
  // A search sent from the masthead's "Find a shabad" box.
  const { q } = useLocalSearchParams<{ q?: string }>();
  useEffect(() => {
    if (q) setQuery(q);
  }, [q]);

  return (
    <Screen masthead width={1080} title="Gurbani" kicker="Today's Hukamnama, the meaning of any shabad, and answers to your questions">
      <View style={{ flexDirection: wide ? "row" : "column", gap: SPACE.lg, alignItems: wide ? "flex-start" : undefined }}>
        {/* The two cards match in height, until search results make the lookup taller. */}
        <View style={{ flex: wide ? 1.25 : undefined, alignSelf: query.trim() ? "flex-start" : "stretch" }}>
          <TodaysHukamnama />
        </View>
        <View style={{ flex: wide ? 1 : undefined, alignSelf: "stretch" }}>
          <Translations query={query} setQuery={setQuery} wide={wide} />
        </View>
      </View>
      <AskAboutGurbani />
    </Screen>
  );
}

const styles = StyleSheet.create({
  linkRow: { flexDirection: "row", alignItems: "center", gap: SPACE.md },
});
