import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { BetaNote, PrimaryAction, TextAction } from "@/components/Discussions";
import { ALL_TOPICS, ForumFront, ForumList, ForumSearch, ForumTitle, Pager, SectionHead, Subjects, Tabs, TopicLines, useForumWidth } from "@/components/Forum";
import { Screen } from "@/components/Screen";
import { useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { WeekStories } from "@/components/ThisWeek";
import { useDiscussionList, useForumTopics, useMyTopics, useSession } from "@/lib/discussions";
import { discussionsEnabled } from "@/lib/supabase";
import { FONT, SPACE } from "@/theme/tokens";

type Tab = "trending" | "news" | "topics" | "new" | "mine";
const TABS: { key: Tab; label: string }[] = [
  { key: "trending", label: "Trending" },
  { key: "news", label: "This week's news" },
  { key: "topics", label: "All topics" },
  { key: "new", label: "New" },
  { key: "mine", label: "Your topics" },
];
const GUIDELINES = "Disagree with ideas, not people. Political, historical and religious debate is welcome from every perspective. Threats, hatred toward any community, harassment and personal information are not. Every post is checked before it appears.";

/** The Discussions front page: what's trending, the busiest topics, this week's news and the subjects, or a search of them all. */
export default function DiscussionsScreen() {
  return discussionsEnabled ? <Discussions /> : <OpeningSoon />;
}

function Guidelines() {
  return <Text variant="meta" color="inkFaint" style={{ fontFamily: FONT.sans, maxWidth: 760 }}>{GUIDELINES}</Text>;
}

/** The page before Supabase is connected: real stories and the subjects, with nothing on it that can't work yet. */
function OpeningSoon() {
  return (
    <Screen masthead>
      <View style={{ gap: 26 }}>
        <ForumTitle title="Discussions open soon" note="A place to talk about the news, Sikhi, Punjab and Sikh life around the world. You'll start the topics yourselves." />
        <Subjects topics={[]} linked={false} />
        <WeekStories title="Stories people will be talking about" />
        <Guidelines />
      </View>
    </Screen>
  );
}

function Discussions() {
  const { uid } = useSession();
  const params = useLocalSearchParams<{ tab?: string; q?: string }>();
  const tab = TABS.find((t) => t.key === params.tab)?.key ?? "trending";
  const [query, setQuery] = useState(params.q ?? "");
  const search = useDebounced(query.trim(), 300);
  // The search is kept in the address, so it is still there on coming back from a discussion.
  useEffect(() => {
    if (Platform.OS === "web" && (params.q ?? "") !== search) router.setParams({ q: search || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what was typed changes the address
  }, [search]);
  const go = (t: Tab) => (t === "topics" ? router.push(ALL_TOPICS) : router.setParams({ tab: t === "trending" ? undefined : t }));
  return (
    <Screen masthead>
      <View style={{ gap: SPACE.lg + 2 }}>
        <ForumSearch value={query} onChange={setQuery} placeholder="Search discussions and topics" />
        <BetaNote />
        <ForumTitle
          title="Discussions"
          note="What Sikhs around the world are talking about"
          right={
            <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "center" }}>
              <TextAction label={uid ? "Your account" : "Sign in"} onPress={() => router.push("/account")} />
              <PrimaryAction label="Start a discussion" onPress={() => router.push(uid ? "/discussions/new" : "/account")} />
            </View>
          }
        />
        {search.length >= 2 ? (
          <Results key={search} search={search} uid={uid} />
        ) : (
          <>
            <Tabs tabs={TABS} value={tab} onChange={go} />
            {tab === "trending" ? <ForumFront uid={uid} onNews={() => go("news")} onNew={() => go("new")} /> : <Listing key={tab} tab={tab as "news" | "new" | "mine"} uid={uid} />}
          </>
        )}
        <Guidelines />
      </View>
    </Screen>
  );
}

const WORDS = {
  news: { title: "This week's news", empty: "No story from this week is being discussed yet. Open one and start." },
  new: { title: "New discussions", empty: "Nobody has started a discussion yet. Yours could be the first." },
  mine: { title: "What you follow", empty: "Nothing here yet. Follow a topic or a discussion and it shows up here." },
} as const;

function Listing({ tab, uid }: { tab: keyof typeof WORDS; uid: string | null }) {
  const { wide } = useForumWidth();
  const [page, setPage] = useState(0);
  const list = useDiscussionList({ listing: tab, uid, page });
  const mine = useMyTopics(tab === "mine" ? uid : null);
  const topics = useForumTopics({ ids: mine.data ?? [] });
  if (tab === "mine" && !uid) return <TextAction label="Sign in to follow topics and find them here ›" onPress={() => router.push("/account")} />;
  return (
    <View style={{ flexDirection: wide ? "row" : "column-reverse", gap: wide ? 36 : 26 }}>
      <View style={wide ? { flex: 2, minWidth: 0 } : undefined}>
        <SectionHead title={WORDS[tab].title} />
        <ForumList q={list} empty={WORDS[tab].empty} />
        <Pager page={page} total={list.data?.total ?? 0} onPage={setPage} />
      </View>
      {tab === "mine" && mine.data?.length && topics.data?.items.length ? (
        <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>
          <SectionHead title="Topics you follow" />
          <TopicLines topics={topics.data.items} />
        </View>
      ) : null}
    </View>
  );
}

function Results({ search, uid }: { search: string; uid: string | null }) {
  const [page, setPage] = useState(0);
  const topics = useForumTopics({ search, limit: 8 });
  const list = useDiscussionList({ listing: "week", search, uid, page });
  return (
    <View style={{ gap: 26 }}>
      {topics.data?.items.length ? (
        <View>
          <SectionHead title="Topics" />
          <TopicLines topics={topics.data.items} />
        </View>
      ) : null}
      <View>
        <SectionHead title="Discussions" />
        <ForumList q={list} empty={`No discussions match “${search}”.`} />
        <Pager page={page} total={list.data?.total ?? 0} onPage={setPage} />
      </View>
    </View>
  );
}
