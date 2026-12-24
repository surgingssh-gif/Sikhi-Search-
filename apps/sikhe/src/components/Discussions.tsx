/**
 * The pieces Discussions are built from, set like the rest of the paper:
 * serif titles, small spaced sans-serif labels, thin rules and no cards.
 * Posts are always shown as plain text, with links detected on display, so
 * nothing anyone writes is ever rendered as HTML.
 */
import { Ionicons } from "@expo/vector-icons";
import { Link, router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, TextInput, useWindowDimensions, View, type TextStyle } from "react-native";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";
import {
  ago,
  authorName,
  categoryName,
  linkify,
  messageOf,
  REPORT_REASONS,
  useArticleDiscussion,
  useAuthors,
  useDiscussionActions,
  useMostDiscussed,
  useSession,
  type DiscussionSummary,
  type PublicProfile,
} from "@/lib/discussions";
import { KIND_WORDS, pageKind, useSavedPages, type PageRef } from "@/lib/pages";
import { joinHref } from "@/lib/signin";
import { discussionsEnabled, discussionsMode } from "@/lib/supabase";
import { Text } from "./Text";

export const discussionHref = (id: string) => `/discussions/${id}` as Href;

/** A small spaced label, like the paper's section labels. */
export function Label({ children, color }: { children: ReactNode; color?: string }) {
  const { colors } = useTheme();
  return <Text style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.8, textTransform: "uppercase", color: color ?? colors.accentInk }}>{children}</Text>;
}

/** A text button in the paper's style: no box, a rule underneath on hover. */
export function TextAction({ label, onPress, active, danger, disabled, accessibilityLabel }: { label: string; onPress: () => void; active?: boolean; danger?: boolean; disabled?: boolean; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ selected: !!active, disabled: !!disabled }} hitSlop={6}>
      {({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => (
        <Text
          style={{
            fontFamily: active ? FONT.sansBold : FONT.sansMedium,
            fontSize: 12,
            letterSpacing: 0.3,
            color: disabled ? colors.inkFaint : danger ? colors.danger : active ? colors.ink : colors.inkSoft,
            textDecorationLine: hovered || pressed ? "underline" : "none",
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** The filled button for the one main action on a page. */
export function PrimaryAction({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: disabled ? colors.sunken : colors.accent, paddingHorizontal: 16, paddingVertical: 9, opacity: pressed ? 0.8 : 1, alignSelf: "flex-start" })}>
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, letterSpacing: 0.4, color: disabled ? colors.inkFaint : colors.onAccent }}>{label}</Text>
    </Pressable>
  );
}

/** A post's text: paragraphs, with links that open in the browser. */
export function PostBody({ text, size = 15.5 }: { text: string; size?: number }) {
  const { colors } = useTheme();
  const style: TextStyle = { fontFamily: FONT.serif, fontSize: size, lineHeight: size * 1.55, color: colors.ink };
  return (
    <View style={{ gap: SPACE.md }}>
      {text.split(/\n{2,}/).map((para, n) => (
        <Text key={n} style={style} selectable>
          {linkify(para).map((part, i) =>
            part.href ? (
              <Text key={i} style={{ color: colors.accentInk, textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => Linking.openURL(part.href!)}>
                {part.text}
              </Text>
            ) : (
              <Text key={i}>{part.text}</Text>
            ),
          )}
        </Text>
      ))}
    </View>
  );
}

/** "By alice · 3 h ago · edited". */
export function Byline({ author, authorId, at, edited, extra }: { author?: PublicProfile; authorId: string | null; at: string; edited?: string | null; extra?: string }) {
  return (
    <Text variant="meta" color="inkFaint" style={{ fontSize: 11.5 }}>
      <Text style={{ fontFamily: FONT.sansBold, color: undefined }}>{authorName(author, authorId)}</Text>
      {author?.is_moderator ? " · Moderator" : ""} · {ago(at)}
      {edited ? " · edited" : ""}
      {extra ? ` · ${extra}` : ""}
    </Text>
  );
}

/** One discussion in a list: category, title, a line of its opening post, and its activity. */
export function DiscussionRow({ d, author, compact = false }: { d: DiscussionSummary; author?: PublicProfile; compact?: boolean }) {
  const { colors } = useTheme();
  return (
    <Link href={discussionHref(d.id)} asChild>
      <Pressable accessibilityRole="link" style={{ paddingVertical: compact ? SPACE.sm : SPACE.md, gap: 4 }}>
        {({ hovered }: { hovered?: boolean }) => (
          <>
            <View style={{ flexDirection: "row", gap: SPACE.sm, alignItems: "center", flexWrap: "wrap" }}>
              {d.pinned && <Label color={colors.ink}>Pinned</Label>}
              <Label>{d.topic_name ?? categoryName(d.category)}</Label>
              {d.article && <Label color={colors.inkFaint}>On the article</Label>}
              {d.locked && <Label color={colors.inkFaint}>Locked</Label>}
            </View>
            <Text style={{ fontFamily: FONT.display, fontSize: compact ? 16 : 19, lineHeight: compact ? 21 : 24, color: colors.ink, textDecorationLine: hovered ? "underline" : "none" }} numberOfLines={3}>
              {d.title}
            </Text>
            {!compact && d.excerpt && (
              <Text variant="small" numberOfLines={2}>
                {d.excerpt}
              </Text>
            )}
            <Text variant="meta" color="inkFaint" style={{ fontSize: 11 }}>
              {d.reply_count === 1 ? "1 reply" : `${d.reply_count} replies`} · active {ago(d.last_activity_at)}
              {author || d.author_id === null ? ` · started by ${authorName(author, d.author_id)}` : ""}
            </Text>
          </>
        )}
      </Pressable>
    </Link>
  );
}

/** A list of discussions divided by hairlines. */
export function DiscussionList({ items, authors, compact, empty }: { items: DiscussionSummary[]; authors?: Map<string, PublicProfile>; compact?: boolean; empty: string }) {
  const { colors } = useTheme();
  if (!items.length) return <Text variant="small" color="inkFaint" style={{ paddingVertical: SPACE.md }}>{empty}</Text>;
  return (
    <View>
      {items.map((d, n) => (
        <View key={d.id} style={n > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line } : undefined}>
          <DiscussionRow d={d} author={d.author_id ? authors?.get(d.author_id) : undefined} compact={compact} />
        </View>
      ))}
    </View>
  );
}

/** A heading with a heavy rule above it, as the paper's sections have. */
export function Head({ title, note, right }: { title: string; note?: string; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 2, borderTopColor: colors.rule, paddingTop: 7, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: SPACE.md }}>
      <View style={{ gap: 2, flexShrink: 1 }}>
        <Text style={{ fontFamily: FONT.display, fontSize: 17, color: colors.ink }} accessibilityRole="header">
          {title}
        </Text>
        {note && <Text variant="meta" color="inkFaint">{note}</Text>}
      </View>
      {right}
    </View>
  );
}

/** A writing box: plain text, with a limit and a counter. */
export function Composer({
  placeholder,
  submitLabel,
  onSubmit,
  max = 5000,
  min = 1,
  initial = "",
  onCancel,
  note,
}: {
  placeholder: string;
  submitLabel: string;
  onSubmit: (text: string) => Promise<unknown>;
  max?: number;
  min?: number;
  initial?: string;
  onCancel?: () => void;
  note?: string;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const length = text.trim().length;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(text.trim());
      setText("");
      setSent(true);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: SPACE.sm }}>
      <TextInput
        value={text}
        onChangeText={(t) => {
          setText(t.slice(0, max));
          setSent(false);
        }}
        placeholder={placeholder}
        placeholderTextColor={colors.inkFaint}
        multiline
        accessibilityLabel={placeholder}
        style={[styles.input, { borderColor: colors.line, color: colors.ink, fontFamily: /[਀-੿]/.test(text) ? FONT.gurmukhi : FONT.serif }]}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.lg, flexWrap: "wrap" }}>
        <PrimaryAction label={busy ? "Sending…" : submitLabel} onPress={submit} disabled={busy || length < min} />
        {onCancel && <TextAction label="Cancel" onPress={onCancel} />}
        <Text variant="meta" color="inkFaint">
          {length} / {max}
        </Text>
      </View>
      {note && <Text variant="meta" color="inkFaint">{note}</Text>}
      {sent && !error && (
        <Text variant="meta" color="inkSoft">
          Sent. It appears once it has been checked against the community guidelines, usually within a minute.
        </Text>
      )}
      {error && (
        <Text variant="meta" style={{ color: colors.danger }} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

/** Report a post: pick a reason, add a note if you like. */
export function ReportForm({ type, id, onDone }: { type: "discussion" | "reply" | "profile"; id: string; onDone: () => void }) {
  const { colors } = useTheme();
  const { report } = useDiscussionActions();
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (done) return <Text variant="meta" color="inkSoft">Thank you. A moderator will look at it.</Text>;
  return (
    <View style={{ gap: SPACE.sm, paddingVertical: SPACE.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }}>
      <Text variant="meta" color="inkSoft">What is wrong with it?</Text>
      <View style={{ gap: 6 }}>
        {REPORT_REASONS.map((r) => (
          <Pressable key={r.value} onPress={() => setReason(r.value)} accessibilityRole="radio" accessibilityState={{ checked: reason === r.value }} style={{ flexDirection: "row", gap: SPACE.sm, alignItems: "center" }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.ink, backgroundColor: reason === r.value ? colors.ink : "transparent" }} />
            <Text variant="small" color="ink">{r.label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={note} onChangeText={(t) => setNote(t.slice(0, 1000))} placeholder="Anything a moderator should know (optional)" placeholderTextColor={colors.inkFaint} multiline style={[styles.input, { minHeight: 60, borderColor: colors.line, color: colors.ink, fontFamily: FONT.sans, fontSize: 13 }]} />
      <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "center" }}>
        <PrimaryAction
          label="Send report"
          disabled={!reason}
          onPress={async () => {
            try {
              await report.mutateAsync({ type, id, reason: reason!, note });
              setDone(true);
            } catch (e) {
              setError(messageOf(e));
            }
          }}
        />
        <TextAction label="Cancel" onPress={onDone} />
      </View>
      {error && <Text variant="meta" style={{ color: colors.danger }}>{error}</Text>}
    </View>
  );
}

/** Why a post isn't public yet, for its author. */
export function StatusNote({ status, reason }: { status: string; reason?: string | null }) {
  const { colors } = useTheme();
  if (status === "approved") return null;
  const text =
    status === "pending"
      ? "Waiting to be checked against the community guidelines. Only you and the moderators can see it."
      : status === "review"
        ? "Held for a moderator to look at. Only you and the moderators can see it."
        : `Not published${reason ? `: ${reason}` : ""}. You can appeal from your account page.`;
  return (
    <View style={{ borderLeftWidth: 2, borderLeftColor: status === "pending" || status === "review" ? colors.inkFaint : colors.danger, paddingLeft: SPACE.sm }}>
      <Text variant="meta" color="inkSoft">{text}</Text>
    </View>
  );
}

/** Shown when Discussions are switched off for this build. */
export function DiscussionsClosed() {
  return (
    <View style={{ gap: SPACE.md, paddingVertical: SPACE.xl, maxWidth: 620 }}>
      <Text style={{ fontFamily: FONT.display, fontSize: 24 }}>Discussions are coming</Text>
      <Text variant="body" color="inkSoft">
        A place for thoughtful conversation about Sikhi, Punjab and Sikh life around the world, alongside the paper&apos;s reporting. It opens once moderation has been set up and tested.
      </Text>
    </View>
  );
}

/** A thin line saying this is a private beta, when it is. */
export function BetaNote() {
  const { colors } = useTheme();
  if (discussionsMode !== "beta") return null;
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingVertical: 6 }}>
      <Text variant="meta" color="inkSoft">Private beta: only invited members can post for now. Everything is checked against the community guidelines before it appears.</Text>
    </View>
  );
}

export const goToDiscussion = (id: string) => router.push(discussionHref(id));

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, paddingHorizontal: 12, height: 32 },
  input: { borderWidth: StyleSheet.hairlineWidth, minHeight: 110, padding: SPACE.md, fontSize: 15.5, lineHeight: 23, textAlignVertical: "top", outlineStyle: "none" } as never,
});

/** Save this page to your profile. Signed out, it leads to a free account and back. */
export function SaveAction({ page }: { page: PageRef }) {
  const { uid } = useSession();
  const saved = useSavedPages(uid);
  const { savePage } = useDiscussionActions();
  const [error, setError] = useState<string | null>(null);
  const on = !!saved.data?.some((s) => s.page_key === page.key);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? "Remove from your saved pages" : "Save to your profile"}
      accessibilityState={{ selected: on }}
      disabled={savePage.isPending}
      hitSlop={6}
      onPress={async () => {
        if (!uid) return router.push(joinHref());
        setError(null);
        try {
          await savePage.mutateAsync({ key: page.key, title: page.title, on: !on });
        } catch (e) {
          setError(messageOf(e));
        }
      }}
      style={[styles.bar, { borderColor: colors.line, backgroundColor: on ? colors.accentWash : "transparent" }]}
    >
      <Ionicons name={on ? "bookmark" : "bookmark-outline"} size={14} color={on ? colors.accentInk : colors.ink} />
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, color: error ? colors.danger : on ? colors.accentInk : colors.ink }}>{error ?? (on ? "Saved" : "Save")}</Text>
    </Pressable>
  );
}

/** Opens a page's one discussion, or the writing page to start it. */
function usePageDiscussion(page: PageRef) {
  const existing = useArticleDiscussion(page.key, discussionsEnabled);
  const open = existing.data?.status === "approved" ? existing.data : null;
  return {
    pending: existing.isPending,
    /** Started but still being checked: only its author sees this. */
    waiting: !!existing.data && !open,
    open,
    go: () =>
      open
        ? goToDiscussion(open.id)
        : router.push({ pathname: "/discussions/new", params: { article: page.key, headline: page.title, kicker: page.kicker ?? "", image: page.image ?? "", published: page.published ?? "" } } as never),
  };
}

/** Near the top of a page: save it, and go to its discussion. */
export function PageBar({ page }: { page: PageRef }) {
  const { colors } = useTheme();
  const { open, waiting, pending, go } = usePageDiscussion(page);
  if (!discussionsEnabled) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
      <SaveAction page={page} />
      {waiting || pending ? null : (
        <Pressable accessibilityRole="button" onPress={go} hitSlop={6} style={[styles.bar, { borderColor: colors.line }]}>
          <Ionicons name="chatbubble-outline" size={14} color={colors.ink} />
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, color: colors.ink }}>{open ? `View discussion${open.reply_count ? ` (${open.reply_count})` : ""}` : "Start a discussion"}</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Under a page: its one discussion. "View discussion" with the real reply
 * count when it exists, "Start a discussion" when it doesn't.
 */
export function PageDiscussion({ page }: { page: PageRef }) {
  const { colors } = useTheme();
  const { open, waiting, pending, go } = usePageDiscussion(page);
  if (!discussionsEnabled) return null;
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg, gap: SPACE.sm, flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
      <View style={{ gap: 2, flexShrink: 1 }}>
        <Text variant="label">Discussion</Text>
        <Text variant="small">
          {open ? (open.reply_count === 1 ? "1 reply so far." : `${open.reply_count} replies so far.`) : pending ? " " : waiting ? "Your discussion is being checked and will appear soon." : KIND_WORDS[pageKind(page.key)].none}
        </Text>
      </View>
      {pending || waiting ? null : <PrimaryAction label={open ? "View discussion" : "Start a discussion"} onPress={go} />}
    </View>
  );
}

/** Under the featured grid: the week's most discussed, only once there is enough genuine activity to say so. */
export function MostDiscussed() {
  const q = useMostDiscussed(4);
  const authors = useAuthors((q.data ?? []).map((d) => d.author_id));
  const { width } = useWindowDimensions();
  if (!discussionsEnabled || !q.data?.length) return null;
  return (
    <View style={{ gap: SPACE.xs }}>
      <Head title="Most discussed" note="Replies in the last seven days" right={<TextAction label="All discussions ›" onPress={() => router.push("/discussions")} />} />
      <View style={{ flexDirection: width >= 900 ? "row" : "column", gap: width >= 900 ? SPACE.xl : 0 }}>
        {q.data.map((d) => (
          <View key={d.id} style={{ flex: width >= 900 ? 1 : undefined }}>
            <DiscussionRow d={d} author={d.author_id ? authors.data?.get(d.author_id) : undefined} compact />
          </View>
        ))}
      </View>
    </View>
  );
}
