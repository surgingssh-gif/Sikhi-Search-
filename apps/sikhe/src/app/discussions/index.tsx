import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Cards, CommunityPage, Feed, FeedTabs, HouseRules, Panel, Section, StartButton, StoriesToDiscuss, TopicJoinRow, useColumns } from "@/components/Community";
import { TextAction } from "@/components/Discussions";
import { ALL_TOPICS, ForumTitle, MoreLink, Pager, Subjects } from "@/components/Forum";
import { Screen } from "@/components/Screen";
import { useDebounced } from "@/components/SearchBox";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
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

/** The home and each list. "own" ones appear once signed in; Home is made of several, so it has no list of its own. */
const VIEWS = {
  home: { listing: "foryou", label: "Home", title: "Discussions", own: false, empty: EMPTY },
  popular: { listing: "week", label: "Popular", title: "Popular this week", own: false, empty: EMPTY },
  news: { listing: "news", label: "This week's news", title: "This week's news", own: false, empty: "No story from this week is being discussed yet. Pick one below and start." },
  new: { listing: "new", label: "New", title: "New", own: false, empty: EMPTY },
  mine: { listing: "mine", label: "From your topics", title: "From your topics", own: true, empty: "Join a topic and everything new in it shows up here." },
  saved: { listing: "bookmarks", label: "Saved", title: "Saved", own: true, empty: "Nothing saved yet. Press Save on a discussion to keep it here. Only you can see it." },
} as const;
type ViewKey = keyof typeof VIEWS;

function Discussions() {
  const { uid } = useSession();
  const { side } = useColumns();
  const params = useLocalSearchParams<{ tab?: string; q?: string }>();
  const view = (params.tab && params.tab in VIEWS ? params.tab : "home") as ViewKey;
  const [query, setQuery] = useState(params.q ?? "");
  const search = useDebounced(query.trim(), 300);
  // The search is kept in the address, so it is still there on coming back from a discussion.
  useEffect(() => {
    if (Platform.OS === "web" && (params.q ?? "") !== search) router.setParams({ q: search || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what was typed changes the address
  }, [search]);
  const tabs = (Object.keys(VIEWS) as ViewKey[]).filter((k) => uid || !VIEWS[k].own || k === view).map((key) => ({ key, label: VIEWS[key].label }));
  const searching = search.length >= 2;
  return (
    <CommunityPage place={searching ? undefined : view} query={query} onQuery={setQuery}>
      {searching ? (
        <Results key={search} search={search} uid={uid} />
      ) : (
        <View style={{ gap: 20 }}>
          {/* The home opens straight on its sections; its name is there for screen readers. */}
          {view === "home" ? <Text level={1} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 }}>{VIEWS.home.title}</Text> : null}
          {side ? null : (
            <View style={{ gap: 18 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 20 }}>
                <StartButton />
                <MoreLink label="All topics" onPress={() => router.push(ALL_TOPICS)} />
              </View>
              <FeedTabs tabs={tabs} value={view} onChange={(t) => router.setParams({ tab: t === "home" ? undefined : t })} />
            </View>
          )}
          {view === "home" ? <Home uid={uid} /> : (
            <>
              <ForumTitle title={VIEWS[view].title} />
              <Listing key={view} view={view} uid={uid} />
            </>
          )}
          {side ? null : <View style={{ paddingTop: 12 }}><HouseRules /></View>}
        </View>
      )}
    </CommunityPage>
  );
}

/** Popular first, then this week's news, then everything else, with nothing shown twice. */
function Home({ uid }: { uid: string | null }) {
  const { three } = useColumns();
  const popular = useDiscussionList({ listing: "week", uid, size: 8 });
  const news = useDiscussionList({ listing: "news", uid, size: 12 });
  const more = useDiscussionList({ listing: "foryou", uid, size: 20 });
  const failed = [popular, news, more].find((q) => q.error);
  if (failed) return <ErrorState message="Discussions couldn't be loaded." onRetry={() => failed.refetch()} />;
  if (!popular.data || !news.data || !more.data) return <Loading label="Opening discussions…" />;
  // Two to a row on a laptop, so a section there never ends on a half-empty row.
  const even = <T,>(list: T[], max: number) => list.slice(0, three && list.length > 1 ? Math.min(max, list.length - (list.length % 2)) : max);
  // Only what people replied to this week counts as popular.
  const top = even(popular.data.items.filter((d) => d.replies_7d > 0), 4);
  const seen = new Set(top.map((d) => d.id));
  const stories = even(news.data.items.filter((d) => !seen.has(d.id)), 4);
  for (const d of stories) seen.add(d.id);
  const rest = more.data.items.filter((d) => !seen.has(d.id)).slice(0, 8);
  const talked = new Set(news.data.items.map((d) => d.article_key!));
  // With nothing popular yet, the latest leads the page instead.
  const others = rest.length ? <Section title={top.length ? "More discussions" : "Latest discussions"} link={more.data.total > seen.size + rest.length ? "See everything new" : undefined} href={"/discussions?tab=new" as Href}><Cards items={rest} /></Section> : null;
  return (
    <View style={{ gap: 36 }}>
      {top.length ? <Section title="Popular this week" link={popular.data.total > top.length ? "All popular" : undefined} href={"/discussions?tab=popular" as Href}><Cards items={top} pairs={three} /></Section> : others}
      <Section title="From this week's news" note={stories.length ? undefined : "Stories people could be talking about. Yours could be the first word."} link={stories.length ? "All of this week" : undefined} href={"/discussions?tab=news" as Href}>
        {stories.length ? <Cards items={stories} pairs={three} /> : null}
        {stories.length < 2 ? <StoriesToDiscuss taken={talked} max={4} pairs={three} /> : null}
      </Section>
      {top.length ? others : null}
    </View>
  );
}

function Listing({ view, uid }: { view: ViewKey; uid: string | null }) {
  const [page, setPage] = useState(0);
  const own = view === "mine" || view === "saved";
  const list = useDiscussionList({ listing: VIEWS[view].listing, uid, page });
  const { three } = useColumns();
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
      {view === "news" && list.data && page === 0 ? (
        <View style={{ paddingTop: list.data.items.length ? 32 : 0 }}>
          <Section title="Stories nobody has started on yet"><StoriesToDiscuss taken={new Set(list.data.items.map((d) => d.article_key!))} max={6} pairs={three} /></Section>
        </View>
      ) : null}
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
