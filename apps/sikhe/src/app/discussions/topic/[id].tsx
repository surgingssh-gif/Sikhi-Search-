import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DiscussionsClosed, PrimaryAction, TextAction } from "@/components/Discussions";
import { ForumList, ForumTitle, MoreLink, Pager, SectionHead, Tabs, TopicLines, useForumWidth } from "@/components/Forum";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { useTopics } from "@/lib/api";
import { categoryName, messageOf, useDiscussionActions, useDiscussionList, useForumTopics, useMyTopics, useSession, type Listing } from "@/lib/discussions";
import { discussionsEnabled } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

const ORDERS: { key: Extract<Listing, "week" | "new" | "top" | "unanswered">; label: string }[] = [
  { key: "week", label: "Top this week" },
  { key: "new", label: "New" },
  { key: "top", label: "Top of all time" },
  { key: "unanswered", label: "No replies yet" },
];

/** One topic: its discussions, and where things stand when Sikhe is following the same story. */
export default function TopicScreen() {
  if (!discussionsEnabled) return <Screen masthead><DiscussionsClosed /></Screen>;
  return <Topic />;
}

function Topic() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { wide } = useForumWidth();
  const { uid } = useSession();
  const [order, setOrder] = useState<(typeof ORDERS)[number]["key"]>("week");
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const topic = useForumTopics({ ids: [id] });
  const t = topic.data?.items[0];
  const list = useDiscussionList({ listing: order, topic: id, uid, page, enabled: !!t });
  const others = useForumTopics({ category: t?.category ?? null, limit: 7 });
  const mine = useMyTopics(uid);
  const { followTopic } = useDiscussionActions();
  const { data: ongoing } = useTopics();
  if (topic.isPending) return <Screen masthead><Loading label="Opening the topic…" /></Screen>;
  if (topic.error) return <Screen masthead><ErrorState message={messageOf(topic.error)} onRetry={() => topic.refetch()} /></Screen>;
  if (!t)
    return (
      <Screen masthead>
        <View style={{ gap: SPACE.md }}>
          <Text variant="body">This topic isn&apos;t available. It may have been merged into another one, or be waiting to be checked.</Text>
          <TextAction label="All topics ›" onPress={() => router.replace("/discussions/topics")} />
        </View>
      </Screen>
    );
  const following = !!mine.data?.includes(t.id);
  // An ongoing story Sikhe follows, when the topic is named after it: "nijjar", "pannun", "bill 21".
  const named = ` ${t.name.toLowerCase()} `;
  const story = ongoing?.find((o) => named.includes(` ${o.id.replace(/-/g, " ")} `));
  const related = (others.data?.items ?? []).filter((o) => o.id !== t.id).slice(0, 5);
  return (
    <Screen masthead>
      <View style={{ gap: SPACE.lg + 2 }}>
        <View style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: "row", gap: SPACE.sm }}>
            <TextAction label="Discussions" onPress={() => router.push("/discussions")} />
            <TextAction label={`› ${categoryName(t.category)}`} accessibilityLabel={categoryName(t.category)} onPress={() => router.push(`/discussions/topics?subject=${t.category}`)} />
          </View>
          <ForumTitle
            title={t.name}
            note={`${t.discussion_count} ${t.discussion_count === 1 ? "discussion" : "discussions"}, ${t.active_7d} active this week`}
            right={
              <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "center" }}>
                <TextAction
                  label={following ? "Following" : "Follow topic"}
                  active={following}
                  onPress={async () => {
                    if (!uid) return router.push("/account");
                    try {
                      await followTopic.mutateAsync({ id: t.id, on: !following });
                      setError(null);
                    } catch (e) {
                      setError(messageOf(e));
                    }
                  }}
                />
                <PrimaryAction label="Start a discussion" onPress={() => router.push(uid ? { pathname: "/discussions/new", params: { topic: t.name, category: t.category } } : "/account")} />
              </View>
            }
          />
          {error ? <Text variant="meta" style={{ color: colors.danger }}>{error}</Text> : null}
        </View>
        <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 36 : 26 }}>
          <View style={wide ? { flex: 2, minWidth: 0 } : undefined}>
            <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink, paddingTop: SPACE.md }}>
              <Tabs tabs={ORDERS} value={order} onChange={(o) => { setOrder(o); setPage(0); }} />
            </View>
            <ForumList q={list} inTopic empty={order === "unanswered" ? "Every discussion here has a reply." : "No discussions here yet."} />
            <Pager page={page} total={list.data?.total ?? 0} onPage={setPage} />
          </View>
          <View style={[{ gap: SPACE.xl }, wide ? { flex: 1, minWidth: 0 } : null]}>
            {story ? (
              <View style={{ gap: SPACE.sm }}>
                <SectionHead title="Where it stands" />
                <Text style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20, color: colors.inkSoft }}>{story.now}</Text>
                <MoreLink label="See the full timeline" onPress={() => router.push(`/week?topic=${story.id}` as Href)} />
              </View>
            ) : null}
            {related.length ? (
              <View>
                <SectionHead title={`More in ${categoryName(t.category)}`} />
                <TopicLines topics={related} />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Screen>
  );
}
