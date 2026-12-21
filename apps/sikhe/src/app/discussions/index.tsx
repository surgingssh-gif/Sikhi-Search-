import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { BetaNote, DiscussionList, Head, PrimaryAction, TextAction } from "@/components/Discussions";
import { Screen } from "@/components/Screen";
import { SearchBox, useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { CATEGORIES, messageOf, useAuthors, useDiscussionList, usePinned, useSession, type Listing } from "@/lib/discussions";
import { discussionsEnabled } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

const LISTINGS: { key: Listing; label: string; needsSignIn?: boolean }[] = [
  { key: "latest", label: "Latest" },
  { key: "trending", label: "Trending" },
  { key: "most", label: "Most discussed" },
  { key: "following", label: "Following", needsSignIn: true },
  { key: "bookmarks", label: "Saved", needsSignIn: true },
];

/** The Discussions front page: pinned conversations, then the chosen listing, with search and categories beside it. */
export default function DiscussionsScreen() {
  return discussionsEnabled ? <Discussions /> : <OpeningSoon />;
}

const GUIDELINES = "Disagree with ideas, not people. Political, historical and religious debate is welcome from every perspective. Threats, hatred toward any community, harassment and personal information are not.";

/** The page before Supabase is connected: what is coming, with nothing on it that can't work yet. */
function OpeningSoon() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  return (
    <Screen masthead title="Discussions" kicker="Conversations from the Sikh community, alongside the paper's reporting">
      <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? SPACE.xxl : SPACE.xl, alignItems: "flex-start" }}>
        <View style={{ flex: wide ? 3 : undefined, width: wide ? undefined : "100%", gap: SPACE.xl }}>
          <View style={{ gap: SPACE.md, maxWidth: 620 }}>
            <Text style={{ fontFamily: FONT.display, fontSize: 24 }} accessibilityRole="header">Discussions open soon</Text>
            <Text variant="body" color="inkSoft">
              A place for thoughtful conversation about Sikhi, Punjab and Sikh life around the world. You will be able to start a discussion, reply to others, and talk about any story in the paper.
            </Text>
            <PrimaryAction label="Start a discussion: opening soon" disabled onPress={() => {}} />
          </View>
          <View style={{ gap: SPACE.sm }}>
            <Head title="What we'll talk about" />
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {CATEGORIES.map((c) => (
                <View key={c.slug} style={{ width: wide ? "33.33%" : "50%", paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }}>
                  <Text style={{ fontFamily: FONT.display, fontSize: 16 }}>{c.name}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : "100%", gap: 6, borderLeftWidth: wide ? StyleSheet.hairlineWidth : 0, borderLeftColor: colors.line, paddingLeft: wide ? SPACE.xl : 0 }}>
          <Text variant="label">Guidelines</Text>
          <Text variant="small">{GUIDELINES}</Text>
          <Text variant="small" color="inkSoft">Every post will be checked against these before it appears.</Text>
        </View>
      </View>
    </Screen>
  );
}

function Discussions() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { uid } = useSession();
  const [listing, setListing] = useState<Listing>("latest");
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const search = useDebounced(query);
  const list = useDiscussionList({ listing, category, search, page, uid });
  const pinned = usePinned();
  const authors = useAuthors([...(list.data?.items ?? []), ...(pinned.data ?? [])].map((d) => d.author_id));
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 20));

  const filters = (
    <View style={{ gap: SPACE.lg }}>
      <SearchBox value={query} onChange={(v) => { setQuery(v); setPage(0); }} placeholder="Search discussions" label="Search discussions" />
      <View style={{ gap: SPACE.sm }}>
        <Text variant="label">Categories</Text>
        <View style={{ flexDirection: wide ? "column" : "row", flexWrap: "wrap", gap: wide ? 6 : SPACE.md }}>
          <TextAction label="All" active={category === null} onPress={() => { setCategory(null); setPage(0); }} />
          {CATEGORIES.map((c) => (
            <TextAction key={c.slug} label={c.name} active={category === c.slug} onPress={() => { setCategory(c.slug); setPage(0); }} />
          ))}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text variant="label">Guidelines</Text>
        <Text variant="small">
          {GUIDELINES}
        </Text>
      </View>
    </View>
  );

  return (
    <Screen masthead title="Discussions" kicker="Conversations from the Sikh community, alongside the paper's reporting">
      <View style={{ gap: SPACE.lg }}>
        <BetaNote />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: SPACE.md }}>
          <View style={{ flexDirection: "row", gap: SPACE.lg, flexWrap: "wrap" }} accessibilityRole="tablist">
            {LISTINGS.filter((l) => !l.needsSignIn || uid).map((l) => (
              <TextAction key={l.key} label={l.label} active={listing === l.key} onPress={() => { setListing(l.key); setPage(0); }} />
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "center" }}>
            <TextAction label={uid ? "Your account" : "Sign in"} onPress={() => router.push("/account")} />
            <PrimaryAction label="Start a discussion" onPress={() => router.push(uid ? "/discussions/new" : "/account")} />
          </View>
        </View>

        <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? SPACE.xxl : SPACE.xl, alignItems: "flex-start" }}>
          <View style={{ flex: wide ? 3 : undefined, width: wide ? undefined : "100%", gap: SPACE.xl }}>
            {!!pinned.data?.length && listing === "latest" && !category && !search && (
              <View style={{ gap: SPACE.xs }}>
                <Head title="Pinned" />
                <DiscussionList items={pinned.data} authors={authors.data} empty="" />
              </View>
            )}
            <View style={{ gap: SPACE.xs }}>
              <Head
                title={search ? `Results for “${search}”` : `${LISTINGS.find((l) => l.key === listing)!.label}${category ? ` in ${CATEGORIES.find((c) => c.slug === category)?.name}` : ""}`}
                note={listing === "trending" ? "Most replies in the last two days" : listing === "most" ? "Most replies in the last seven days" : undefined}
              />
              {list.isPending ? (
                <Loading label="Opening discussions…" />
              ) : list.error ? (
                <ErrorState message={messageOf(list.error)} onRetry={() => list.refetch()} />
              ) : (
                <DiscussionList
                  items={list.data.items}
                  authors={authors.data}
                  empty={
                    listing === "following"
                      ? "You aren't following any discussions yet. Follow one to see its new replies here."
                      : listing === "bookmarks"
                        ? "Nothing saved yet. Saved discussions are private to you."
                        : listing === "trending" || listing === "most"
                          ? "Nothing has enough recent activity to list here yet."
                          : search
                            ? "No discussions match that search."
                            : "No discussions here yet. Start the first one."
                  }
                />
              )}
              {pages > 1 && (
                <View style={[styles.pager, { borderTopColor: colors.line }]}>
                  <TextAction label="‹ Newer" disabled={page === 0} onPress={() => setPage((p) => p - 1)} />
                  <Text variant="meta" color="inkFaint">Page {page + 1} of {pages}</Text>
                  <TextAction label="Older ›" disabled={page + 1 >= pages} onPress={() => setPage((p) => p + 1)} />
                </View>
              )}
            </View>
          </View>
          <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : "100%", borderLeftWidth: wide ? StyleSheet.hairlineWidth : 0, borderLeftColor: colors.line, paddingLeft: wide ? SPACE.xl : 0 }}>
            {filters}
          </View>
        </View>
        <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sans }}>
          Every post is checked against the community guidelines before it appears. Private messages are not available.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pager: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.md, marginTop: SPACE.sm },
});
