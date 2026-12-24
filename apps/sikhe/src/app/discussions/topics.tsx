import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { DiscussionsClosed, FORUM_RADIUS, TextAction } from "@/components/Discussions";
import { CommunityPage, FeedTabs, Panel, useColumns } from "@/components/Community";
import { ForumTitle, MoreLink, TopicLines } from "@/components/Forum";
import { SearchBox } from "@/components/SearchBox";
import { Screen } from "@/components/Screen";
import { useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { CATEGORIES, categoryName, useForumTopics } from "@/lib/discussions";
import { discussionsEnabled } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { SPACE } from "@/theme/tokens";

const ORDERS = [{ key: "active", label: "Most active" }, { key: "name", label: "A to Z" }, { key: "newest", label: "Newest" }] as const;

/** Every topic, by subject; or, with a subject chosen, everything in it. */
export default function AllTopicsScreen() {
  const { subject } = useLocalSearchParams<{ subject?: string }>();
  const { three, side } = useColumns();
  const { colors } = useTheme();
  const [order, setOrder] = useState<(typeof ORDERS)[number]["key"]>("active");
  const [query, setQuery] = useState("");
  const search = useDebounced(query.trim(), 250);
  const chosen = CATEGORIES.find((c) => c.slug === subject);
  const topics = useForumTopics({ category: chosen?.slug ?? null, search, order });
  if (!discussionsEnabled) return <Screen masthead><DiscussionsClosed /></Screen>;
  const all = topics.data?.items ?? [];
  const cols = three ? 3 : side ? 2 : 1;
  const cell = { width: `${100 / cols}%` as `${number}%`, paddingHorizontal: 18 };
  const groups = CATEGORIES.map((c) => ({ ...c, topics: all.filter((t) => t.category === c.slug) })).filter((g) => g.topics.length);
  const flat = !!chosen || search.length > 0;
  const per = Math.ceil(all.length / cols);
  return (
    <CommunityPage place="topics">
      <View style={{ gap: 18 }}>
        <View style={{ gap: SPACE.sm }}>
          {chosen || !side ? <TextAction label={chosen ? "‹ All topics" : "‹ Discussions"} onPress={() => router.push(chosen ? "/discussions/topics" : "/discussions")} /> : null}
          <ForumTitle title={chosen?.name ?? "All topics"} note={topics.data ? `${topics.data.total} ${topics.data.total === 1 ? "topic" : "topics"}. Start a discussion under a new name to add one.` : undefined} right={<View style={{ borderWidth: StyleSheet.hairlineWidth, borderRadius: FORUM_RADIUS, borderColor: colors.line, width: side ? 240 : "100%" }}><SearchBox value={query} onChange={setQuery} placeholder="Find a topic" label="Find a topic" plain /></View>} />
        </View>
        <FeedTabs tabs={[...ORDERS]} value={order} onChange={setOrder} />
        {topics.isPending ? (
          <Loading label="Opening topics…" />
        ) : topics.error ? (
          <ErrorState message="Topics couldn't be loaded." onRetry={() => topics.refetch()} />
        ) : !all.length ? (
          <Text variant="small" color="inkFaint">{search ? `No topic matches “${search}”. Start a discussion and create it.` : "No topics here yet. Start a discussion and create the first."}</Text>
        ) : flat ? (
          <View style={{ flexDirection: "row", marginHorizontal: -18 }}>
            {Array.from({ length: cols }, (_, n) => <View key={n} style={cell}><TopicLines topics={all.slice(n * per, (n + 1) * per)} plain /></View>)}
          </View>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -18, rowGap: SPACE.xl }}>
            {groups.map((g) => (
              <View key={g.slug} style={cell}>
                <Panel title={g.name} first><TopicLines topics={g.topics.slice(0, 5)} plain /></Panel>
                {g.topics.length > 5 ? <View style={{ paddingTop: 6 }}><MoreLink label={`All ${g.topics.length} in ${categoryName(g.slug)}`} onPress={() => router.push(`/discussions/topics?subject=${g.slug}`)} /></View> : null}
              </View>
            ))}
          </View>
        )}
      </View>
    </CommunityPage>
  );
}
