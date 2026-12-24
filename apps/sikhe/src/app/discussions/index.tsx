import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { CommunityPage, Feed, FeedTabs, HomeSide, Panel, StartLine, TopicJoinRow } from "@/components/Community";
import { TextAction } from "@/components/Discussions";
import { ForumTitle, Pager, Subjects } from "@/components/Forum";
import { Screen } from "@/components/Screen";
import { useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { WeekStories } from "@/components/ThisWeek";
import { useDiscussionList, useForumTopics, useMyTopics, useSession } from "@/lib/discussions";
import { joinHref } from "@/lib/signin";
import { discussionsEnabled, discussionsMode } from "@/lib/supabase";
import { FONT, SPACE } from "@/theme/tokens";

const EMPTY = discussionsMode === "beta" ? "No discussions yet. Invited members are trying it out first." : "Nobody has started a discussion yet. Yours could be the first.";

const GUIDELINES = "Disagree with ideas, not people. Political, historical and religious debate is welcome from every perspective. Threats, hatred toward any community, harassment and personal information are not. Every post is checked before it appears.";

/** The Discussions home: a feed of posts, the reader's topics beside it, or a search of everything. */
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

type Tab = "foryou" | "mine" | "new";
const TABS: { key: Tab; label: string }[] = [
  { key: "foryou", label: "For you" },
  { key: "mine", label: "Your topics" },
  { key: "new", label: "New" },
];
/** What each view shows, and what it says while it is empty. */
const VIEWS = {
  foryou: { listing: "foryou", place: "home", title: null, empty: EMPTY },
  mine: { listing: "mine", place: "home", title: null, empty: "Join a topic and everything new in it shows up here." },
  new: { listing: "new", place: "home", title: null, empty: EMPTY },
  popular: { listing: "week", place: "popular", title: "Popular this week", empty: EMPTY },
  news: { listing: "news", place: "news", title: "This week's news", empty: "No story from this week is being discussed yet. Open one and start." },
  saved: { listing: "bookmarks", place: "saved", title: "Saved", empty: "Nothing saved yet. Press Save under a post to keep it here. Only you can see it." },
} as const;

function Discussions() {
  const { uid } = useSession();
  const params = useLocalSearchParams<{ tab?: string; q?: string }>();
  const view = (params.tab && params.tab in VIEWS ? params.tab : "foryou") as keyof typeof VIEWS;
  const [query, setQuery] = useState(params.q ?? "");
  const search = useDebounced(query.trim(), 300);
  // The search is kept in the address, so it is still there on coming back from a discussion.
  useEffect(() => {
    if (Platform.OS === "web" && (params.q ?? "") !== search) router.setParams({ q: search || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what was typed changes the address
  }, [search]);
  const v = VIEWS[view];
  const searching = search.length >= 2;
  return (
    <CommunityPage place={searching ? undefined : v.place} query={query} onQuery={setQuery} right={<HomeSide />}>
      {searching ? (
        <Results key={search} search={search} uid={uid} />
      ) : (
        <View>
          {v.title ? (
            <ForumTitle title={v.title} />
          ) : (
            <View style={{ gap: 20 }}>
              <StartLine />
              <FeedTabs tabs={TABS} value={view as Tab} onChange={(t) => router.setParams({ tab: t === "foryou" ? undefined : t })} />
            </View>
          )}
          <Listing key={view} view={view} uid={uid} />
        </View>
      )}
    </CommunityPage>
  );
}

function Listing({ view, uid }: { view: keyof typeof VIEWS; uid: string | null }) {
  const [page, setPage] = useState(0);
  const own = view === "mine" || view === "saved";
  const list = useDiscussionList({ listing: VIEWS[view].listing, uid, page });
  if (own && !uid)
    return (
      <View style={{ paddingVertical: SPACE.xl }}>
        <TextAction label={view === "saved" ? "Sign in to save posts and find them here ›" : "Sign in to join topics and find them here ›"} onPress={() => router.push(joinHref())} />
      </View>
    );
  return (
    <View>
      <Feed q={list} empty={VIEWS[view].empty} />
      <Pager page={page} total={list.data?.total ?? 0} onPage={setPage} />
    </View>
  );
}

function Results({ search, uid }: { search: string; uid: string | null }) {
  const [page, setPage] = useState(0);
  const topics = useForumTopics({ search, limit: 6 });
  const list = useDiscussionList({ listing: "week", search, uid, page });
  const mine = useMyTopics(uid);
  return (
    <View style={{ gap: 24 }}>
      {topics.data?.items.length ? (
        <Panel title="Topics" first>
          {topics.data.items.map((t) => <TopicJoinRow key={t.id} t={t} joined={!!mine.data?.some((m) => m.id === t.id)} />)}
        </Panel>
      ) : null}
      <Panel title="Discussions" first={!topics.data?.items.length}>
        <Feed q={list} empty={`No discussions match “${search}”.`} />
        <Pager page={page} total={list.data?.total ?? 0} onPage={setPage} />
      </Panel>
    </View>
  );
}
