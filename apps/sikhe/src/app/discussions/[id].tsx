import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import {
  Composer,
  DiscussionsClosed,
  Label,
  FORUM_RADIUS,
  PostBody,
  PrimaryAction,
  ReportForm,
  StatusNote,
  TextAction,
} from "@/components/Discussions";
import { Avatar, CommunityPage, FeedTabs, HouseRules, Panel, PollBox, QuietAction, ShareAction, SideStory, StoryBox, TopicJoinRow, TopicTag, Upvote, useCard, useColumns } from "@/components/Community";
import { count, topicHref } from "@/components/Forum";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import {
  ago,
  authorName,
  categoryName,
  messageOf,
  thread,
  useAuthors,
  useDiscussion,
  useDiscussionActions,
  useMyMarks,
  useMyProfile,
  useRelated,
  useReplies,
  useDiscussionList,
  useForumTopics,
  useHiddenPeople,
  useMyTopics,
  usePoll,
  useSession,
  type PublicProfile,
  type Reply,
} from "@/lib/discussions";
import { joinHref } from "@/lib/signin";
import { discussionsEnabled, supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";
import { usePageTitle } from "@/lib/page-title";

/** One discussion: its opening post, then the replies as threads. */
export default function DiscussionScreen() {
  if (!discussionsEnabled) return <Screen masthead title="Discussions"><DiscussionsClosed /></Screen>;
  return <DiscussionPage />;
}

function DiscussionPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { narrow, side } = useColumns();
  const { uid } = useSession();
  const me = useMyProfile(uid);
  const isMod = me.data?.role === "moderator" || me.data?.role === "admin";
  const d = useDiscussion(id);
  usePageTitle(d.data?.title);
  const replies = useReplies(id);
  const marks = useMyMarks(id, uid);
  const related = useRelated(d.data);
  const topics = useForumTopics({ ids: d.data?.topic_id ? [d.data.topic_id] : [] });
  const active = useDiscussionList({ listing: "week", uid, size: 6 });
  const poll = usePoll(id);
  const hidden = useHiddenPeople(uid);
  const joined = useMyTopics(uid);
  const [order, setOrder] = useState<"top" | "newest" | "active">("top");
  const authors = useAuthors([d.data?.author_id ?? null, ...(replies.data ?? []).map((r) => r.author_id), ...(related.data ?? []).map((r) => r.author_id)]);
  const card = useCard();
  const actions = useDiscussionActions();
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (d.isPending) return <CommunityPage><Loading label="Opening the discussion…" /></CommunityPage>;
  if (d.error) return <CommunityPage><ErrorState message={messageOf(d.error)} onRetry={() => d.refetch()} /></CommunityPage>;
  if (!d.data)
    return (
      <CommunityPage>
        <View style={{ gap: SPACE.md, paddingVertical: SPACE.xl }}>
          <Text variant="body">This discussion isn&apos;t available. It may have been removed, or be waiting for review.</Text>
          <TextAction label="All discussions ›" onPress={() => router.replace("/discussions")} />
        </View>
      </CommunityPage>
    );

  const disc = d.data;
  const topic = topics.data?.items[0];
  const same = (disc.topic_id ? related.data ?? [] : []).slice(0, 3);
  const others = (active.data?.items ?? []).filter((r) => r.id !== disc.id && !same.some((x) => x.id === r.id)).slice(0, 4);
  const mine = !!uid && disc.author_id === uid;
  const act = async (f: () => Promise<unknown>) => {
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const controls = async (patch: { p_pinned?: boolean; p_locked?: boolean; p_slow_mode_seconds?: number }) =>
    act(async () => {
      const { error: e } = await supabase()!.rpc("set_discussion_controls", { p_id: disc.id, ...patch });
      if (e) throw e;
      await d.refetch();
    });
  const voted = marks.data?.voted.has(`discussion:${disc.id}`);

  const name = authorName(disc.author_id ? authors.data?.get(disc.author_id) : undefined, disc.author_id);
  const picture = disc.author_id ? authors.data?.get(disc.author_id)?.avatar_url : null;
  const right = (
    <>
      {topic ? (
        <Panel title="About this topic" first>
          <TopicJoinRow t={topic} joined={!!joined.data?.some((m) => m.id === topic.id)} />
          {topic.about ? <Text style={{ fontFamily: FONT.serif, fontSize: 14, lineHeight: 20.5, color: colors.inkSoft }}>{topic.about}</Text> : null}
        </Panel>
      ) : null}
      {topic && same.length ? <Panel title={`More in ${topic.name}`}>{same.map((r) => <SideStory key={r.id} d={r} note={count(r.reply_count, "reply", "replies")} />)}</Panel> : null}
      {others.length ? <Panel title="Also being discussed" first={!topic}>{others.map((r) => <SideStory key={r.id} d={r} note={count(r.reply_count, "reply", "replies")} />)}</Panel> : null}
      {side ? null : <HouseRules />}
    </>
  );

  return (
    <CommunityPage topic={topic} right={right}>
      <View style={{ gap: 20 }}>
        <QuietAction label={topic ? `‹ ${topic.name}` : "‹ Discussions"} onPress={() => router.push(topic ? topicHref(topic.id) : "/discussions")} />
        <View style={{ ...card, padding: narrow ? 16 : 22, flexDirection: "row", gap: narrow ? 0 : 15 }}>
          {narrow ? null : <Avatar name={name} picture={picture} />}
          <View style={{ flex: 1, minWidth: 0, gap: 14 }}>
            <View style={{ gap: 7 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 9, rowGap: 6 }}>
                {narrow ? <Avatar name={name} picture={picture} size={24} /> : null}
                <TopicTag id={disc.topic_id} name={topic?.name ?? categoryName(disc.category)} />
                <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 16, color: colors.inkFaint }}>{[name, ago(disc.created_at), disc.edited_at ? "edited" : null].filter(Boolean).join("  ·  ")}</Text>
                {disc.pinned && <Label color={colors.ink}>Pinned</Label>}
                {disc.locked && <Label color={colors.inkFaint}>Locked</Label>}
                {disc.slow_mode_seconds > 0 && <Label color={colors.inkFaint}>Slow mode</Label>}
              </View>
              <Text style={{ fontFamily: FONT.display, fontSize: narrow ? 22 : 25, lineHeight: narrow ? 28 : 32, letterSpacing: -0.2 }} accessibilityRole="header">{disc.title}</Text>
              {mine && <StatusNote status={disc.status} reason={disc.status_reason} />}
            </View>
            {editing ? (
              <Composer
                initial={disc.body}
                placeholder="Your opening post"
                submitLabel="Save changes"
                max={10000}
                onCancel={() => setEditing(false)}
                note="Edited posts are checked again before they reappear."
                onSubmit={async (body) => {
                  await actions.edit.mutateAsync({ type: "discussion", id: disc.id, body });
                  setEditing(false);
                }}
              />
            ) : (
              <PostBody text={disc.body} size={16} />
            )}
            {disc.article ? <StoryBox article={disc.article} articleKey={disc.article_key} title={disc.title} /> : null}
            {poll.data ? <PollBox id={disc.id} poll={poll.data} locked={disc.locked || disc.status !== "approved"} /> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 22, rowGap: 10 }}>
              <Upvote score={disc.score} on={voted} label={disc.title} onPress={() => (uid ? act(() => actions.vote.mutateAsync({ type: "discussion", id: disc.id })) : router.push(joinHref()))} />
              {uid && <QuietAction label={marks.data?.bookmarked ? "Saved" : "Save"} on={marks.data?.bookmarked} onPress={() => act(() => actions.bookmark.mutateAsync({ id: disc.id, on: !marks.data?.bookmarked }))} />}
              <ShareAction id={disc.id} title={disc.title} />
              {uid && <QuietAction label={marks.data?.following ? "Following" : "Follow"} on={marks.data?.following} onPress={() => act(() => actions.follow.mutateAsync({ id: disc.id, on: !marks.data?.following }))} />}
              {mine && !disc.locked && <QuietAction label="Edit" onPress={() => setEditing(true)} />}
              {(mine || isMod) && <QuietAction label="Delete" onPress={() => act(async () => { await actions.remove.mutateAsync({ type: "discussion", id: disc.id }); router.replace("/discussions"); })} />}
              {uid && !mine && <QuietAction label="Report" onPress={() => setReporting((r) => !r)} />}
            </View>
            {reporting && <ReportForm type="discussion" id={disc.id} onDone={() => setReporting(false)} />}
            {isMod && (
              <View style={{ flexDirection: "row", gap: SPACE.lg, flexWrap: "wrap", alignItems: "center" }}>
                <Text variant="label">Moderator</Text>
                <TextAction label={disc.pinned ? "Unpin" : "Pin"} onPress={() => controls({ p_pinned: !disc.pinned })} />
                <TextAction label={disc.locked ? "Unlock" : "Lock"} onPress={() => controls({ p_locked: !disc.locked })} />
                <TextAction label={disc.slow_mode_seconds ? "End slow mode" : "Slow mode (5 min)"} onPress={() => controls({ p_slow_mode_seconds: disc.slow_mode_seconds ? 0 : 300 })} />
                <TextAction label="Moderation queue ›" onPress={() => router.push("/admin")} />
              </View>
            )}
            {error && <Text variant="meta" style={{ color: colors.danger }} accessibilityLiveRegion="polite">{error}</Text>}
          </View>
        </View>

        {disc.status === "approved" && !disc.locked ? (
          <ReplyBox uid={uid} me={me.data?.username} picture={me.data?.avatar_url} onSubmit={(body) => actions.reply.mutateAsync({ discussion: disc.id, parent: null, body })} />
        ) : disc.locked ? (
          <Text variant="small" color="inkFaint">This discussion is locked: no new replies.</Text>
        ) : null}
        <View style={{ gap: 18 }}>
          {disc.reply_count > 1 ? (
            <FeedTabs tabs={[{ key: "top", label: "Best" }, { key: "newest", label: "New" }, { key: "active", label: "Most discussed" }]} value={order} onChange={setOrder} />
          ) : null}
          {replies.isPending ? (
            <Loading />
          ) : replies.error ? (
            <ErrorState message={messageOf(replies.error)} onRetry={() => replies.refetch()} />
          ) : (
            <Threads nodes={thread(replies.data, order)} c={{ authors: authors.data, uid, isMod, voted: marks.data?.voted, locked: disc.locked, discussionId: disc.id, asker: disc.author_id, hidden: hidden.data }} />
          )}
        </View>
      </View>
    </CommunityPage>
  );
}

/** One quiet line until it's pressed, then the full writing box. */
function ReplyBox({ uid, me, picture, onSubmit }: { uid: string | null; me?: string; picture?: string | null; onSubmit: (body: string) => Promise<unknown> }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  if (open) return <Composer placeholder="What do you think?" submitLabel="Reply" onSubmit={onSubmit} onCancel={() => setOpen(false)} />;
  return (
    <View style={{ backgroundColor: colors.sunken, borderRadius: FORUM_RADIUS, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: 10, paddingVertical: 10 }}>
      {me ? <Avatar name={me} picture={picture} size={28} /> : null}
      <Text onPress={() => (uid ? setOpen(true) : router.push(joinHref()))} accessibilityRole="button" style={{ flex: 1, fontFamily: FONT.sans, fontSize: 15, lineHeight: 28, color: colors.inkFaint }}>{uid ? "Add your reply" : "Sign in to reply"}</Text>
      <PrimaryAction round label={uid ? "Reply" : "Sign in"} onPress={() => (uid ? setOpen(true) : router.push(joinHref()))} />
    </View>
  );
}

type Node = ReturnType<typeof thread>[number];
/** What every reply needs to know about the page it is on. */
interface Context {
  authors?: Map<string, PublicProfile>;
  uid: string | null;
  isMod: boolean;
  voted?: Set<string>;
  locked: boolean;
  discussionId: string;
  asker: string | null;
  hidden?: Set<string>;
}

/** How many answers to one reply are shown before "more replies". */
const SHOWN = 3;

function Threads({ nodes, c, nested }: { nodes: Node[]; c: Context; nested?: boolean }) {
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  if (!nodes.length) return <Text variant="small" color="inkFaint">No replies yet. Yours could be the first.</Text>;
  const shown = nested && !all && nodes.length > SHOWN ? nodes.slice(0, SHOWN - 1) : nodes;
  return (
    <View style={{ gap: nested ? 16 : 22 }}>
      {shown.map((n) => <ReplyView key={n.reply.id} node={n} c={c} />)}
      {shown.length < nodes.length ? (
        <Text accessibilityRole="button" onPress={() => setAll(true)} style={{ fontFamily: FONT.sansBold, fontSize: 12, lineHeight: 17, color: colors.accentInk }}>{nodes.length - shown.length} more replies ›</Text>
      ) : null}
    </View>
  );
}

/** One reply, with a line down to its answers so it is clear who is talking to whom. */
function ReplyView({ node, c }: { node: Node; c: Context }) {
  const { colors } = useTheme();
  const { narrow } = useColumns();
  const actions = useDiscussionActions();
  const r: Reply = node.reply;
  const muted = !!r.author_id && !!c.hidden?.has(r.author_id);
  const [folded, setFolded] = useState<boolean | null>(null);
  const hidden = folded ?? muted;
  const [mode, setMode] = useState<"none" | "reply" | "edit" | "report">("none");
  const [error, setError] = useState<string | null>(null);
  const mine = !!c.uid && r.author_id === c.uid;
  const deleted = !!r.deleted_at;
  const isVoted = c.voted?.has(`reply:${r.id}`);
  const profile = r.author_id ? c.authors?.get(r.author_id) : undefined;
  const name = deleted ? "[deleted]" : authorName(profile, r.author_id);
  const act = async (f: () => Promise<unknown>) => {
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const small = narrow && r.depth > 0;
  return (
    <View style={{ flexDirection: "row", gap: small ? 8 : 12 }}>
      <View style={{ alignItems: "center", width: small ? 20 : 28 }}>
        <Avatar name={name} picture={deleted ? null : profile?.avatar_url} size={small ? 20 : 28} />
        {node.children.length && !hidden ? <View style={{ flex: 1, width: 1, backgroundColor: colors.line, marginTop: 6 }} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 7, flexShrink: 1 }}>
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, lineHeight: 18, color: colors.ink }}>{hidden && muted ? "Someone you muted" : name}</Text>
            {!deleted && r.author_id && r.author_id === c.asker ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 10.5, lineHeight: 15, color: colors.accentInk, backgroundColor: colors.accentWash, paddingHorizontal: 6 }}>Asked this</Text> : null}
            {profile?.is_moderator ? <Text style={{ fontFamily: FONT.sansBold, fontSize: 10.5, lineHeight: 15, color: colors.accentInk }}>Moderator</Text> : null}
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 18, color: colors.inkFaint }}>{ago(r.created_at)}{r.edited_at ? "  ·  edited" : ""}</Text>
          </View>
          <QuietAction label={hidden ? "Show" : "Hide"} onPress={() => setFolded(!hidden)} />
        </View>
        {hidden ? null : (
          <>
            {mine && <StatusNote status={r.status} reason={r.status_reason} />}
            {mode === "edit" ? (
              <Composer initial={r.body} placeholder="Your reply" submitLabel="Save" onCancel={() => setMode("none")} onSubmit={async (body) => { await actions.edit.mutateAsync({ type: "reply", id: r.id, body }); setMode("none"); }} />
            ) : deleted ? (
              <Text variant="small" color="inkFaint">This reply was deleted.</Text>
            ) : (
              <PostBody text={r.body} size={15} />
            )}
            {!deleted && (
              <View style={{ flexDirection: "row", columnGap: 20, rowGap: 8, flexWrap: "wrap", alignItems: "center", paddingTop: 1 }}>
                <Upvote score={r.score} on={isVoted} label={`${name}'s reply`} onPress={() => (c.uid ? r.status === "approved" && act(() => actions.vote.mutateAsync({ type: "reply", id: r.id })) : router.push(joinHref()))} />
                {c.uid && !c.locked && r.depth < 4 && r.status === "approved" && <QuietAction label="Reply" onPress={() => setMode(mode === "reply" ? "none" : "reply")} />}
                {mine && <QuietAction label="Edit" onPress={() => setMode("edit")} />}
                {(mine || c.isMod) && <QuietAction label="Delete" onPress={() => act(() => actions.remove.mutateAsync({ type: "reply", id: r.id }))} />}
                {c.uid && !mine && <QuietAction label="Report" onPress={() => setMode(mode === "report" ? "none" : "report")} />}
              </View>
            )}
            {error && <Text variant="meta" style={{ color: colors.danger }}>{error}</Text>}
            {mode === "report" && <ReportForm type="reply" id={r.id} onDone={() => setMode("none")} />}
            {mode === "reply" && (
              <Composer placeholder="Write a reply" submitLabel="Reply" onCancel={() => setMode("none")} onSubmit={async (body) => { await actions.reply.mutateAsync({ discussion: c.discussionId, parent: r.id, body }); setMode("none"); }} />
            )}
            {node.children.length > 0 && <View style={{ paddingTop: 12 }}><Threads nodes={node.children} c={c} nested /></View>}
          </>
        )}
      </View>
    </View>
  );
}
