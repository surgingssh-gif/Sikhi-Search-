import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { CommunityPage, Feed, FeedTabs, HouseRules, JoinButton, Panel, QuietAction, StartButton, TopicJoinRow, useColumns } from "@/components/Community";
import { DiscussionsClosed, FORUM_RADIUS, PrimaryAction, TextAction } from "@/components/Discussions";
import { count, MoreLink, Pager } from "@/components/Forum";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { useTopics } from "@/lib/api";
import { categoryName, markTopicSeen, messageOf, useDiscussionActions, useDiscussionList, useForumTopics, useMyProfile, useMyTopics, useSession, type ForumTopic, type Listing } from "@/lib/discussions";
import { discussionsEnabled } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT } from "@/theme/tokens";
import { usePageTitle } from "@/lib/page-title";

const ORDERS: { key: Extract<Listing, "week" | "new" | "top" | "stories">; label: string }[] = [
  { key: "week", label: "Popular" },
  { key: "new", label: "New" },
  { key: "top", label: "Best of all time" },
  { key: "stories", label: "Sikhe's stories" },
];

/** One topic: what it's for, where things stand when Sikhe is following the same story, and its posts. */
export default function TopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!discussionsEnabled) return <Screen masthead><DiscussionsClosed /></Screen>;
  return <Topic key={id} id={id} />;
}

function Topic({ id }: { id: string }) {
  const { colors } = useTheme();
  const { narrow, side } = useColumns();
  const { uid } = useSession();
  const [order, setOrder] = useState<(typeof ORDERS)[number]["key"]>("week");
  const [page, setPage] = useState(0);
  const [describing, setDescribing] = useState(false);
  const topic = useForumTopics({ ids: [id] });
  const t = topic.data?.items[0];
  usePageTitle(t && `${t.name}: Discussions`);
  const list = useDiscussionList({ listing: order, topic: id, uid, page, enabled: !!t });
  const others = useForumTopics({ category: t?.category ?? null, limit: 7 });
  const mine = useMyTopics(uid);
  const me = useMyProfile(uid);
  const { data: ongoing } = useTopics();
  const qc = useQueryClient();
  const joined = !!mine.data?.some((m) => m.id === id);
  // Opening a topic clears its "new" count.
  useEffect(() => {
    if (joined) markTopicSeen(id).then(() => qc.invalidateQueries({ queryKey: ["my-topics"] })).catch(() => {});
  }, [id, joined, qc]);
  if (topic.isPending) return <CommunityPage><Loading label="Opening the topic…" /></CommunityPage>;
  if (topic.error) return <CommunityPage><ErrorState message={messageOf(topic.error)} onRetry={() => topic.refetch()} /></CommunityPage>;
  if (!t)
    return (
      <CommunityPage>
        <Text variant="body">This topic isn&apos;t available. It may have been merged into another one, or be waiting to be checked.</Text>
        <TextAction label="All topics ›" onPress={() => router.replace("/discussions/topics")} />
      </CommunityPage>
    );
  // An ongoing story Sikhe follows, when the topic is named after it: "nijjar", "pannun", "bill 21".
  const named = ` ${t.name.toLowerCase()} `;
  const story = ongoing?.find((o) => named.includes(` ${o.id.replace(/-/g, " ")} `));
  const related = (others.data?.items ?? []).filter((o) => o.id !== t.id).slice(0, 4);
  const isMod = me.data?.role === "moderator" || me.data?.role === "admin";
  const serif = { fontFamily: FONT.serif, fontSize: 14, lineHeight: 20.5, color: colors.inkSoft };
  const right = (
    <>
      <Panel title="In this topic" first>
        <Text style={serif}>{count(t.member_count, "member", "members")}</Text>
        <Text style={serif}>{count(t.discussion_count, "discussion", "discussions")}</Text>
        <Text style={serif}>{t.active_7d} active this week</Text>
      </Panel>
      {t.rules ? <Panel title="Topic rules"><Text style={serif}>{t.rules}</Text></Panel> : null}
      {related.length ? <Panel title={`More in ${categoryName(t.category)}`}>{related.map((o) => <TopicJoinRow key={o.id} t={o} joined={!!mine.data?.some((m) => m.id === o.id)} />)}</Panel> : null}
      {side ? null : <HouseRules />}
    </>
  );
  return (
    <CommunityPage topic={t} right={right}>
      <View>
        <View style={{ gap: 16 }}>
          {side ? null : <QuietAction label="‹ Discussions" onPress={() => router.push("/discussions")} />}
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <View style={{ flexGrow: 1, flexShrink: 1, minWidth: narrow ? "100%" : 0, gap: 2 }}>
              <Text accessibilityRole="header" style={{ fontFamily: FONT.serifBold, fontSize: narrow ? 23 : 26, lineHeight: narrow ? 29 : 33, color: colors.ink }}>{t.name}</Text>
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12.5, lineHeight: 17, color: colors.inkFaint }}>{categoryName(t.category)}  ·  {t.member_count ? count(t.member_count, "member", "members") : count(t.discussion_count, "discussion", "discussions")}</Text>
            </View>
            <JoinButton id={t.id} name={t.name} joined={joined} />
            {side ? null : <StartButton topic={t} />}
          </View>
          {t.about ? <Text style={{ fontFamily: FONT.serif, fontSize: 15, lineHeight: 22, color: colors.inkSoft }}>{t.about}</Text> : null}
          {isMod && !describing ? <TextAction label={t.about ? "Edit description and rules" : "Add a description and rules"} onPress={() => setDescribing(true)} /> : null}
          {describing ? <Describe t={t} onDone={() => setDescribing(false)} /> : null}
          {story ? (
            <View style={{ backgroundColor: colors.accentWash, borderRadius: FORUM_RADIUS, paddingHorizontal: 18, paddingVertical: 15, gap: 4 }}>
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 17, color: colors.inkFaint }}><Text style={{ fontFamily: FONT.sansBold, fontSize: 12, color: colors.ink }}>Where it stands</Text>  ·  from Sikhe&apos;s reporting</Text>
              <Text style={{ fontFamily: FONT.serif, fontSize: 14.5, lineHeight: 21, color: colors.ink }}>{story.now}</Text>
              <MoreLink label="See the full timeline" onPress={() => router.push(`/week?topic=${story.id}` as Href)} />
            </View>
          ) : null}
          <FeedTabs tabs={ORDERS} value={order} onChange={(o) => { setOrder(o); setPage(0); }} />
        </View>
        <View style={{ height: 16 }} />
        <Feed q={list} inTopic empty={order === "stories" ? "None of Sikhe's stories is being discussed here yet." : "No discussions here yet."} />
        <Pager page={page} total={list.data?.total ?? 0} onPage={setPage} />
      </View>
    </CommunityPage>
  );
}

/** For moderators: what a topic is for, and any rules of its own. */
function Describe({ t, onDone }: { t: ForumTopic; onDone: () => void }) {
  const { colors } = useTheme();
  const { describeTopic } = useDiscussionActions();
  const [about, setAbout] = useState(t.about ?? "");
  const [rules, setRules] = useState(t.rules ?? "");
  const box = [styles.input, { borderColor: colors.line, color: colors.ink }];
  return (
    <View style={{ gap: 10 }}>
      <TextInput value={about} onChangeText={(v) => setAbout(v.slice(0, 240))} placeholder="What this topic is for" placeholderTextColor={colors.inkFaint} accessibilityLabel="What this topic is for" multiline style={box} />
      <TextInput value={rules} onChangeText={(v) => setRules(v.slice(0, 600))} placeholder="Rules for this topic, one per line (optional)" placeholderTextColor={colors.inkFaint} accessibilityLabel="Rules for this topic" multiline style={box} />
      <View style={{ flexDirection: "row", gap: 18, alignItems: "center" }}>
        <PrimaryAction round label="Save" disabled={describeTopic.isPending} onPress={() => describeTopic.mutate({ id: t.id, about, rules }, { onSuccess: onDone })} />
        <TextAction label="Cancel" onPress={onDone} />
      </View>
      {describeTopic.error ? <Text variant="meta" style={{ color: colors.danger }}>{messageOf(describeTopic.error)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: FORUM_RADIUS, minHeight: 64, padding: 12, fontFamily: FONT.serif, fontSize: 14.5, lineHeight: 21, textAlignVertical: "top", outlineStyle: "none" } as never,
});
