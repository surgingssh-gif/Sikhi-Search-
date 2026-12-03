import { Ionicons } from "@expo/vector-icons";
import { Link, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { HukamnamaSheet } from "@/components/Hukamnama";
import { Screen } from "@/components/Screen";
import { SearchBox, useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { Card, Chip, Divider, ErrorState, Loading, Section } from "@/components/ui";
import { friendlyError } from "@/lib/api";
import { guessMode, LAST_ANG, useGurbaniSearch, type GurbaniSearchMode, type SearchHit } from "@/lib/gurbani";
import { englishOf } from "@/lib/shabad";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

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

export default function GurbaniScreen() {
  const [query, setQuery] = useState("");
  const [chosenMode, setChosenMode] = useState<GurbaniSearchMode | null>(null);
  // A search sent from the masthead's "Find a shabad" box.
  const { q } = useLocalSearchParams<{ q?: string }>();
  useEffect(() => {
    if (q) setQuery(q);
  }, [q]);
  const settled = useDebounced(query);
  const mode = chosenMode ?? guessMode(query);
  const searching = query.trim().length >= 1;


  return (
    <Screen masthead width={1180}>
      <HukamnamaSheet short />

      <View style={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: SPACE.xl }}>
        <Section title="Translations">
          <Text variant="small">
            Look up any shabad in Sri Guru Granth Sahib Ji and read it with its translation. Type the first letter of each word, a few words in Gurmukhi, words from the English meaning, or an Ang number.
          </Text>
          <View style={{ gap: SPACE.sm }}>
            <SearchBox value={query} onChange={setQuery} placeholder="Look up a shabad" label="Look up a shabad" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
              {MODES.map((m) => (
                <Chip key={m.id} label={m.label} active={m.id === mode} onPress={() => setChosenMode(m.id)} />
              ))}
            </View>
            <Text variant="meta">{MODES.find((m) => m.id === mode)!.hint}</Text>
          </View>
          {searching && <SearchResults query={settled} mode={mode} />}
        </Section>

      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  linkRow: { flexDirection: "row", alignItems: "center", gap: SPACE.md },
});
