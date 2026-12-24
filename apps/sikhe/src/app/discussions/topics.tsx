import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DiscussionsClosed, TextAction } from "@/components/Discussions";
import { ForumSearch, ForumTitle, MoreLink, SectionHead, Tabs, TopicLines, useForumWidth } from "@/components/Forum";
import { Screen } from "@/components/Screen";
import { useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { CATEGORIES, categoryName, useForumTopics } from "@/lib/discussions";
import { discussionsEnabled } from "@/lib/supabase";
import { SPACE } from "@/theme/tokens";

const ORDERS = [{ key: "active", label: "Most active" }, { key: "name", label: "A to Z" }, { key: "newest", label: "Newest" }] as const;

/** Every topic, by subject; or, with a subject chosen, everything in it. */
export default function AllTopicsScreen() {
  const { subject } = useLocalSearchParams<{ subject?: string }>();
  const { wide, narrow } = useForumWidth();
  const [order, setOrder] = useState<(typeof ORDERS)[number]["key"]>("active");
  const [query, setQuery] = useState("");
  const search = useDebounced(query.trim(), 250);
  const chosen = CATEGORIES.find((c) => c.slug === subject);
  const topics = useForumTopics({ category: chosen?.slug ?? null, search, order });
  if (!discussionsEnabled) return <Screen masthead><DiscussionsClosed /></Screen>;
  const all = topics.data?.items ?? [];
  const cols = wide ? 3 : narrow ? 1 : 2;
  const cell = { width: `${100 / cols}%` as `${number}%`, paddingHorizontal: 18 };
  const groups = CATEGORIES.map((c) => ({ ...c, topics: all.filter((t) => t.category === c.slug) })).filter((g) => g.topics.length);
  const flat = !!chosen || search.length > 0;
  const per = Math.ceil(all.length / cols);
  return (
    <Screen masthead>
      <View style={{ gap: SPACE.lg + 2 }}>
        <ForumSearch value={query} onChange={setQuery} placeholder={chosen ? `Find a topic in ${chosen.name}` : "Find a topic"} />
        <View style={{ gap: SPACE.sm }}>
          <TextAction label={chosen ? "‹ All topics" : "‹ Discussions"} onPress={() => router.push(chosen ? "/discussions/topics" : "/discussions")} />
          <ForumTitle title={chosen?.name ?? "All topics"} note={topics.data ? `${topics.data.total} ${topics.data.total === 1 ? "topic" : "topics"}. Start a discussion under a new name to add one.` : undefined} right={<Tabs tabs={[...ORDERS]} value={order} onChange={setOrder} />} />
        </View>
        {topics.isPending ? (
          <Loading label="Opening topics…" />
        ) : topics.error ? (
          <ErrorState message="Topics couldn't be loaded." onRetry={() => topics.refetch()} />
        ) : !all.length ? (
          <Text variant="small" color="inkFaint">{search ? `No topic matches “${search}”. Start a discussion and create it.` : "No topics here yet. Start a discussion and create the first."}</Text>
        ) : flat ? (
          <View>
            <SectionHead title={search ? "Matching topics" : `Topics in ${chosen!.name}`} />
            <View style={{ flexDirection: "row", marginHorizontal: -18 }}>
              {Array.from({ length: cols }, (_, n) => <View key={n} style={cell}><TopicLines topics={all.slice(n * per, (n + 1) * per)} plain /></View>)}
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -18, rowGap: SPACE.xl }}>
            {groups.map((g) => (
              <View key={g.slug} style={cell}>
                <SectionHead title={g.name} />
                <TopicLines topics={g.topics.slice(0, 5)} plain />
                {g.topics.length > 5 ? <View style={{ paddingTop: 6 }}><MoreLink label={`All ${g.topics.length} in ${categoryName(g.slug)}`} onPress={() => router.push(`/discussions/topics?subject=${g.slug}`)} /></View> : null}
              </View>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}
