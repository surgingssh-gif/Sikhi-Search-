import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  BetaNote,
  Byline,
  Composer,
  DiscussionList,
  DiscussionsClosed,
  Head,
  Label,
  PostBody,
  ReportForm,
  StatusNote,
  TextAction,
} from "@/components/Discussions";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import {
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
  useSession,
  type PublicProfile,
  type Reply,
} from "@/lib/discussions";
import { discussionsEnabled, supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

/** One discussion: its opening post, then the replies as threads. */
export default function DiscussionScreen() {
  if (!discussionsEnabled) return <Screen masthead title="Discussions"><DiscussionsClosed /></Screen>;
  return <DiscussionPage />;
}

function DiscussionPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { uid } = useSession();
  const me = useMyProfile(uid);
  const isMod = me.data?.role === "moderator" || me.data?.role === "admin";
  const d = useDiscussion(id);
  const replies = useReplies(id);
  const marks = useMyMarks(id, uid);
  const related = useRelated(d.data);
  const authors = useAuthors([d.data?.author_id ?? null, ...(replies.data ?? []).map((r) => r.author_id), ...(related.data ?? []).map((r) => r.author_id)]);
  const actions = useDiscussionActions();
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (d.isPending) return <Screen masthead><Loading label="Opening the discussion…" /></Screen>;
  if (d.error) return <Screen masthead><ErrorState message={messageOf(d.error)} onRetry={() => d.refetch()} /></Screen>;
  if (!d.data)
    return (
      <Screen masthead>
        <View style={{ gap: SPACE.md, paddingVertical: SPACE.xl }}>
          <Text variant="body">This discussion isn&apos;t available. It may have been removed, or be waiting for review.</Text>
          <TextAction label="All discussions ›" onPress={() => router.replace("/discussions")} />
        </View>
      </Screen>
    );

  const disc = d.data;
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

  return (
    <Screen masthead back>
      <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? SPACE.xxl : SPACE.xl, alignItems: "flex-start" }}>
        <View style={{ flex: wide ? 3 : undefined, width: wide ? undefined : "100%", maxWidth: 760, gap: SPACE.lg }}>
          <BetaNote />
          <View style={{ gap: SPACE.sm }}>
            <View style={{ flexDirection: "row", gap: SPACE.sm, flexWrap: "wrap" }}>
              <Label>{categoryName(disc.category)}</Label>
              {disc.pinned && <Label color={colors.ink}>Pinned</Label>}
              {disc.locked && <Label color={colors.inkFaint}>Locked</Label>}
              {disc.slow_mode_seconds > 0 && <Label color={colors.inkFaint}>Slow mode</Label>}
            </View>
            <Text style={{ fontFamily: FONT.display, fontSize: wide ? 32 : 26, lineHeight: wide ? 38 : 31, letterSpacing: -0.3 }} accessibilityRole="header">
              {disc.title}
            </Text>
            <Byline author={disc.author_id ? authors.data?.get(disc.author_id) : undefined} authorId={disc.author_id} at={disc.created_at} edited={disc.edited_at} />
            {mine && <StatusNote status={disc.status} reason={disc.status_reason} />}
          </View>

          {disc.article && (
            <View style={[styles.article, { borderColor: colors.line }]}>
              <Text variant="label">The article</Text>
              <TextAction label={disc.article.headline} onPress={() => router.push(disc.article!.url as never)} />
              {!!disc.article.published && <Text variant="meta" color="inkFaint">Published {disc.article.published}</Text>}
            </View>
          )}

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
            <PostBody text={disc.body} size={16.5} />
          )}

          <View style={[styles.bar, { borderColor: colors.line }]}>
            <TextAction label={`${voted ? "Upvoted" : "Upvote"} · ${disc.score}`} active={voted} disabled={!uid || disc.status !== "approved"} onPress={() => act(() => actions.vote.mutateAsync({ type: "discussion", id: disc.id }))} />
            {uid && <TextAction label={marks.data?.following ? "Following" : "Follow"} active={marks.data?.following} onPress={() => act(() => actions.follow.mutateAsync({ id: disc.id, on: !marks.data?.following }))} />}
            {uid && <TextAction label={marks.data?.bookmarked ? "Saved" : "Save"} active={marks.data?.bookmarked} onPress={() => act(() => actions.bookmark.mutateAsync({ id: disc.id, on: !marks.data?.bookmarked }))} />}
            {mine && !disc.locked && <TextAction label="Edit" onPress={() => setEditing(true)} />}
            {(mine || isMod) && <TextAction label="Delete" danger onPress={() => act(async () => { await actions.remove.mutateAsync({ type: "discussion", id: disc.id }); router.replace("/discussions"); })} />}
            {uid && !mine && <TextAction label="Report" onPress={() => setReporting((r) => !r)} />}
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

          <View style={{ gap: SPACE.md }}>
            <Head title={disc.reply_count === 1 ? "1 reply" : `${disc.reply_count} replies`} />
            {replies.isPending ? (
              <Loading />
            ) : replies.error ? (
              <ErrorState message={messageOf(replies.error)} onRetry={() => replies.refetch()} />
            ) : (
              <Threads nodes={thread(replies.data)} authors={authors.data} uid={uid} isMod={isMod} voted={marks.data?.voted} locked={disc.locked} discussionId={disc.id} />
            )}
            {disc.status === "approved" && !disc.locked ? (
              uid ? (
                <Composer placeholder="Add a reply" submitLabel="Reply" onSubmit={(body) => actions.reply.mutateAsync({ discussion: disc.id, parent: null, body })} />
              ) : (
                <TextAction label="Sign in to reply ›" onPress={() => router.push("/account")} />
              )
            ) : disc.locked ? (
              <Text variant="small" color="inkFaint">This discussion is locked: no new replies.</Text>
            ) : null}
          </View>
        </View>

        <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : "100%", gap: SPACE.xs }}>
          <Head title="Related discussions" />
          <DiscussionList items={related.data ?? []} authors={authors.data} compact empty="Nothing related yet." />
        </View>
      </View>
    </Screen>
  );
}

type Node = ReturnType<typeof thread>[number];

function Threads({ nodes, authors, uid, isMod, voted, locked, discussionId }: { nodes: Node[]; authors?: Map<string, PublicProfile>; uid: string | null; isMod: boolean; voted?: Set<string>; locked: boolean; discussionId: string }) {
  if (!nodes.length) return <Text variant="small" color="inkFaint">No replies yet.</Text>;
  return (
    <View style={{ gap: SPACE.md }}>
      {nodes.map((n) => (
        <ReplyView key={n.reply.id} node={n} authors={authors} uid={uid} isMod={isMod} voted={voted} locked={locked} discussionId={discussionId} />
      ))}
    </View>
  );
}

function ReplyView({ node, authors, uid, isMod, voted, locked, discussionId }: { node: Node; authors?: Map<string, PublicProfile>; uid: string | null; isMod: boolean; voted?: Set<string>; locked: boolean; discussionId: string }) {
  const { colors } = useTheme();
  const actions = useDiscussionActions();
  const [mode, setMode] = useState<"none" | "reply" | "edit" | "report">("none");
  const [error, setError] = useState<string | null>(null);
  const r: Reply = node.reply;
  const mine = !!uid && r.author_id === uid;
  const deleted = !!r.deleted_at;
  const isVoted = voted?.has(`reply:${r.id}`);
  const act = async (f: () => Promise<unknown>) => {
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(messageOf(e));
    }
  };
  return (
    <View style={{ gap: SPACE.sm }}>
      <View style={{ gap: 6 }}>
        <Byline author={r.author_id ? authors?.get(r.author_id) : undefined} authorId={deleted ? null : r.author_id} at={r.created_at} edited={r.edited_at} />
        {mine && <StatusNote status={r.status} reason={r.status_reason} />}
        {mode === "edit" ? (
          <Composer initial={r.body} placeholder="Your reply" submitLabel="Save" onCancel={() => setMode("none")} onSubmit={async (body) => { await actions.edit.mutateAsync({ type: "reply", id: r.id, body }); setMode("none"); }} />
        ) : deleted ? (
          <Text variant="small" color="inkFaint">[deleted]</Text>
        ) : (
          <PostBody text={r.body} size={15} />
        )}
        {!deleted && (
          <View style={{ flexDirection: "row", gap: SPACE.lg, flexWrap: "wrap" }}>
            <TextAction label={`${isVoted ? "Upvoted" : "Upvote"} · ${r.score}`} active={isVoted} disabled={!uid || r.status !== "approved"} onPress={() => act(() => actions.vote.mutateAsync({ type: "reply", id: r.id }))} />
            {uid && !locked && r.depth < 4 && r.status === "approved" && <TextAction label="Reply" onPress={() => setMode(mode === "reply" ? "none" : "reply")} />}
            {mine && <TextAction label="Edit" onPress={() => setMode("edit")} />}
            {(mine || isMod) && <TextAction label="Delete" danger onPress={() => act(() => actions.remove.mutateAsync({ type: "reply", id: r.id }))} />}
            {uid && !mine && <TextAction label="Report" onPress={() => setMode(mode === "report" ? "none" : "report")} />}
          </View>
        )}
        {error && <Text variant="meta" style={{ color: colors.danger }}>{error}</Text>}
        {mode === "report" && <ReportForm type="reply" id={r.id} onDone={() => setMode("none")} />}
        {mode === "reply" && (
          <Composer placeholder="Write a reply" submitLabel="Reply" onCancel={() => setMode("none")} onSubmit={async (body) => { await actions.reply.mutateAsync({ discussion: discussionId, parent: r.id, body }); setMode("none"); }} />
        )}
      </View>
      {node.children.length > 0 && (
        <View style={{ borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line, paddingLeft: SPACE.lg, gap: SPACE.md }}>
          {node.children.map((c) => (
            <ReplyView key={c.reply.id} node={c} authors={authors} uid={uid} isMod={isMod} voted={voted} locked={locked} discussionId={discussionId} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  article: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.sm, gap: 4 },
  bar: { flexDirection: "row", gap: SPACE.lg, flexWrap: "wrap", borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.sm },
});
