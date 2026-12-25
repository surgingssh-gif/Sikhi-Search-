import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { DiscussionsClosed, Head, PostBody, PrimaryAction, TextAction } from "@/components/Discussions";
import { Drafts, useWaiting } from "@/components/Newsroom";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { ago, messageOf, useMyProfile, usePostingMode, useSession } from "@/lib/discussions";
import { discussionsEnabled, supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

type QueueItem = {
  target_type: "discussion" | "reply" | "profile";
  target_id: string;
  status: string;
  title: string | null;
  body: string;
  author_id: string | null;
  created_at: string;
  ai_decision: string | null;
  ai_category: string | null;
  ai_confidence: number | null;
  ai_explanation: string | null;
  open_reports: number;
};

/**
 * The moderators' desk. Every action here is a database function that checks
 * the caller's role on the server; this page only shows what they may see.
 */
export default function AdminScreen() {
  if (!discussionsEnabled) return <Screen masthead title="Moderation"><DiscussionsClosed /></Screen>;
  return <Admin />;
}

function Admin() {
  const { uid, ready } = useSession();
  const me = useMyProfile(uid);
  const waiting = useWaiting(me.data?.role === "admin");
  const [picked, setTab] = useState<"stories" | "queue" | "accounts" | "appeals" | "history" | "audit" | "settings" | null>(null);
  // Signed out there is no profile to wait for.
  if (ready && !uid)
    return (
      <Screen masthead title="Admin">
        <View style={{ gap: SPACE.lg, alignItems: "flex-start" }}>
          <Text variant="body">Sign in with an administrator or moderator account to open this page.</Text>
          <PrimaryAction label="Sign in" onPress={() => router.push("/account")} />
        </View>
      </Screen>
    );
  if (!ready || me.isPending) return <Screen masthead title="Moderation"><Loading /></Screen>;
  const role = me.data?.role;
  const tab = picked ?? (role === "admin" ? "stories" : "queue");
  if (role !== "moderator" && role !== "admin")
    return (
      <Screen masthead title="Moderation">
        <Text variant="body">This page is for moderators.</Text>
      </Screen>
    );
  return (
    <Screen masthead title={role === "admin" ? "Admin" : "Moderation"} kicker="Decisions here are recorded">
      <View style={{ gap: SPACE.xl }}>
        <View style={{ flexDirection: "row", gap: SPACE.lg, flexWrap: "wrap" }}>
          {role === "admin" && <TextAction label={waiting.data ? `Stories (${waiting.data})` : "Stories"} active={tab === "stories"} onPress={() => setTab("stories")} />}
          <TextAction label="Queue" active={tab === "queue"} onPress={() => setTab("queue")} />
          <TextAction label="Flagged accounts" active={tab === "accounts"} onPress={() => setTab("accounts")} />
          <TextAction label="Appeals" active={tab === "appeals"} onPress={() => setTab("appeals")} />
          <TextAction label="Decisions" active={tab === "history"} onPress={() => setTab("history")} />
          {role === "admin" && <TextAction label="Audit log" active={tab === "audit"} onPress={() => setTab("audit")} />}
          {role === "admin" && <TextAction label="Settings" active={tab === "settings"} onPress={() => setTab("settings")} />}
        </View>
        {tab === "stories" && role === "admin" && <Drafts />}
        {tab === "queue" && <Queue />}
        {tab === "accounts" && <Accounts admin={role === "admin"} />}
        {tab === "appeals" && <Appeals />}
        {tab === "history" && <History />}
        {tab === "audit" && <Audit />}
        {tab === "settings" && <Settings />}
      </View>
    </Screen>
  );
}

function Reason({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { colors } = useTheme();
  return <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.inkFaint} multiline style={[styles.input, { borderColor: colors.line, color: colors.ink }]} accessibilityLabel={placeholder} />;
}

function Queue() {
  const sb = supabase()!;
  const q = useQuery({
    queryKey: ["mod-queue"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await sb.rpc("moderation_queue", { p_limit: 50 });
      if (error) throw error;
      return data as QueueItem[];
    },
  });
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState message={messageOf(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data.length) return <Text variant="small" color="inkFaint">Nothing waiting. Everything has been checked.</Text>;
  return (
    <View style={{ gap: SPACE.xl }}>
      {q.data.map((item) => (
        <QueueRow key={item.target_type + item.target_id} item={item} onDone={() => q.refetch()} />
      ))}
    </View>
  );
}

function QueueRow({ item, onDone }: { item: QueueItem; onDone: () => void }) {
  const { colors } = useTheme();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const decide = async (decision: "APPROVE" | "BLOCK" | "REMOVE") => {
    setError(null);
    const { error: e } = await supabase()!.rpc("moderate", { p_type: item.target_type, p_id: item.target_id, p_decision: decision, p_reasoning: reason, p_category: item.ai_category });
    if (e) setError(messageOf(e));
    else onDone();
  };
  return (
    <View style={{ gap: SPACE.sm, borderTopWidth: 2, borderTopColor: colors.rule, paddingTop: SPACE.sm }}>
      <Text variant="meta" color="inkFaint">
        {item.target_type} · {item.status} · {ago(item.created_at)}
        {item.open_reports ? ` · ${item.open_reports} open report${item.open_reports > 1 ? "s" : ""}` : ""}
      </Text>
      {item.title && <Text style={{ fontFamily: FONT.display, fontSize: 18 }}>{item.title}</Text>}
      <PostBody text={item.body.slice(0, 3000)} size={14.5} />
      {item.ai_decision && (
        <View style={{ borderLeftWidth: 2, borderLeftColor: colors.inkFaint, paddingLeft: SPACE.sm }}>
          <Text variant="meta" color="inkSoft">
            Automatic check: {item.ai_decision}
            {item.ai_category && item.ai_category !== "none" ? ` · ${item.ai_category.replace(/_/g, " ")}` : ""}
            {item.ai_confidence != null ? ` · ${Math.round(Number(item.ai_confidence) * 100)}% sure` : ""}
          </Text>
          {item.ai_explanation && <Text variant="meta" color="inkSoft">{item.ai_explanation}</Text>}
        </View>
      )}
      <Reason value={reason} onChange={setReason} placeholder="Your reasoning (required, recorded and shown to the author if restricted)" />
      <View style={{ flexDirection: "row", gap: SPACE.lg, flexWrap: "wrap" }}>
        <TextAction label="Approve" onPress={() => decide("APPROVE")} disabled={reason.trim().length < 10} />
        <TextAction label="Block" danger onPress={() => decide("BLOCK")} disabled={reason.trim().length < 10} />
        <TextAction label="Remove" danger onPress={() => decide("REMOVE")} disabled={reason.trim().length < 10} />
        {item.target_type === "discussion" && <TextAction label="Open ›" onPress={() => router.push(`/discussions/${item.target_id}`)} />}
      </View>
      {error && <Text variant="meta" style={{ color: colors.danger }}>{error}</Text>}
    </View>
  );
}

function Accounts({ admin }: { admin: boolean }) {
  const { colors } = useTheme();
  const sb = supabase()!;
  const q = useQuery({
    queryKey: ["flagged"],
    queryFn: async () => {
      const { data, error } = await sb.rpc("flagged_accounts");
      if (error) throw error;
      return data as { user_id: string; username: string; blocked_7d: number; reviewed_7d: number; reports_7d: number; reporters_7d: number; posts_1h: number; duplicates_24h: number; active_restriction: string | null }[];
    },
  });
  const [who, setWho] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("7");
  const [msg, setMsg] = useState<string | null>(null);
  const restrict = async (kind: "warning" | "posting_hold" | "suspension" | "ban") => {
    const { error } = await sb.rpc("restrict_account", { p_user: who, p_kind: kind, p_reason: reason, p_days: kind === "ban" || kind === "warning" ? null : Number(days) || 7 });
    setMsg(error ? messageOf(error) : "Done. It's in the audit log.");
    q.refetch();
  };
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState message={messageOf(q.error)} onRetry={() => q.refetch()} />;
  return (
    <View style={{ gap: SPACE.lg }}>
      <Text variant="small" color="inkSoft">Accounts are listed for their conduct (blocked posts, reports from several members, bursts or repeated posts), never for their views.</Text>
      {!q.data.length && <Text variant="small" color="inkFaint">No accounts flagged.</Text>}
      {q.data.map((a) => (
        <View key={a.user_id} style={{ gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.sm }}>
          <Text variant="small" color="ink" style={{ fontFamily: FONT.sansBold }}>@{a.username}{a.active_restriction ? ` · ${a.active_restriction}` : ""}</Text>
          <Text variant="meta" color="inkSoft">
            {a.blocked_7d} blocked · {a.reviewed_7d} held · {a.reports_7d} reports from {a.reporters_7d} members (7 days) · {a.posts_1h} posts in the last hour · {a.duplicates_24h} repeats today
          </Text>
          <TextAction label={who === a.user_id ? "Close" : "Act on this account"} onPress={() => setWho(who === a.user_id ? null : a.user_id)} />
          {who === a.user_id && (
            <View style={{ gap: SPACE.sm }}>
              <Reason value={reason} onChange={setReason} placeholder="Reason (required, shown to the member)" />
              <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "center", flexWrap: "wrap" }}>
                <Text variant="meta">Days</Text>
                <TextInput value={days} onChangeText={setDays} keyboardType="number-pad" style={[styles.input, { minHeight: 0, width: 60, borderColor: colors.line, color: colors.ink }]} />
                <TextAction label="Warn" disabled={reason.length < 10} onPress={() => restrict("warning")} />
                <TextAction label="Hold posts" disabled={reason.length < 10} onPress={() => restrict("posting_hold")} />
                <TextAction label="Suspend" danger disabled={reason.length < 10} onPress={() => restrict("suspension")} />
                {admin && <TextAction label="Ban" danger disabled={reason.length < 10} onPress={() => restrict("ban")} />}
              </View>
            </View>
          )}
        </View>
      ))}
      {msg && <Text variant="meta">{msg}</Text>}
    </View>
  );
}

function Appeals() {
  const { colors } = useTheme();
  const sb = supabase()!;
  const q = useQuery({
    queryKey: ["appeals"],
    queryFn: async () => {
      const { data, error } = await sb.from("appeals").select("*").eq("status", "open").order("created_at");
      if (error) throw error;
      return data as { id: number; target_type: string | null; target_id: string | null; restriction_id: number | null; body: string; created_at: string }[];
    },
  });
  const [notes, setNotes] = useState<Record<number, string>>({});
  const decide = async (id: number, overturn: boolean) => {
    await sb.rpc("decide_appeal", { p_id: id, p_overturn: overturn, p_note: notes[id] ?? "" });
    q.refetch();
  };
  if (q.isPending) return <Loading />;
  if (!q.data?.length) return <Text variant="small" color="inkFaint">No open appeals.</Text>;
  return (
    <View style={{ gap: SPACE.lg }}>
      {q.data.map((a) => (
        <View key={a.id} style={{ gap: SPACE.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.sm }}>
          <Text variant="meta" color="inkFaint">Appeal against {a.restriction_id ? "an account restriction" : `a ${a.target_type}`} · {ago(a.created_at)}</Text>
          <PostBody text={a.body} size={14.5} />
          <Reason value={notes[a.id] ?? ""} onChange={(v) => setNotes({ ...notes, [a.id]: v })} placeholder="Your answer to the member (required)" />
          <View style={{ flexDirection: "row", gap: SPACE.lg }}>
            <TextAction label="Overturn" disabled={(notes[a.id] ?? "").length < 10} onPress={() => decide(a.id, true)} />
            <TextAction label="Uphold" disabled={(notes[a.id] ?? "").length < 10} onPress={() => decide(a.id, false)} />
          </View>
        </View>
      ))}
    </View>
  );
}

function History() {
  const { colors } = useTheme();
  const sb = supabase()!;
  const spend = useQuery({ queryKey: ["mod-spend"], queryFn: async () => (await sb.rpc("moderation_spend")).data as { day: string; decisions: number; cost_usd: number }[] });
  const q = useQuery({
    queryKey: ["mod-history"],
    queryFn: async () => {
      const { data, error } = await sb.from("moderation_decisions").select("*").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data as { id: number; target_type: string; source: string; decision: string; category: string | null; confidence: number | null; explanation: string | null; reasoning: string | null; created_at: string }[];
    },
  });
  if (q.isPending) return <Loading />;
  return (
    <View style={{ gap: SPACE.lg }}>
      {!!spend.data?.length && (
        <Text variant="meta" color="inkSoft">
          Automatic checks today: {spend.data[0]!.decisions}, costing ${Number(spend.data[0]!.cost_usd).toFixed(3)}.
        </Text>
      )}
      {(q.data ?? []).map((d) => (
        <View key={d.id} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 6 }}>
          <Text variant="meta" color="ink">
            {d.decision} · {d.target_type} · {d.source === "human" ? "moderator" : d.source === "ai" ? "automatic" : "rule"}
            {d.category && d.category !== "none" ? ` · ${d.category.replace(/_/g, " ")}` : ""} · {ago(d.created_at)}
          </Text>
          <Text variant="meta" color="inkSoft">{d.reasoning ?? d.explanation}</Text>
        </View>
      ))}
    </View>
  );
}

function Audit() {
  const { colors } = useTheme();
  const q = useQuery({
    queryKey: ["audit"],
    queryFn: async () => {
      const { data, error } = await supabase()!.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data as { id: number; actor_id: string | null; action: string; target_type: string | null; target_id: string | null; detail: Record<string, unknown>; created_at: string }[];
    },
  });
  if (q.isPending) return <Loading />;
  return (
    <View>
      {(q.data ?? []).map((a) => (
        <View key={a.id} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingVertical: 6 }}>
          <Text variant="meta" color="ink">{a.action} · {a.target_type} {a.target_id?.slice(0, 8)} · {ago(a.created_at)}</Text>
          {Object.keys(a.detail ?? {}).length > 0 && <Text variant="meta" color="inkFaint">{JSON.stringify(a.detail)}</Text>}
        </View>
      ))}
    </View>
  );
}

function Settings() {
  const qc = useQueryClient();
  const mode = usePostingMode();
  const [msg, setMsg] = useState<string | null>(null);
  const set = async (m: "off" | "beta" | "open") => {
    const { error } = await supabase()!.rpc("set_posting_mode", { p_mode: m });
    setMsg(error ? messageOf(error) : `Posting is now ${m}.`);
    qc.invalidateQueries({ queryKey: ["posting-mode"] });
  };
  return (
    <View style={{ gap: SPACE.md }}>
      <Head title="Who can post" note={`Now: ${mode.data ?? "…"}`} />
      <Text variant="small">Off: nobody but moderators. Beta: only accounts marked as beta members. Open: any verified member. Reading is unaffected.</Text>
      <View style={{ flexDirection: "row", gap: SPACE.lg }}>
        <TextAction label="Off" active={mode.data === "off"} onPress={() => set("off")} />
        <TextAction label="Beta" active={mode.data === "beta"} onPress={() => set("beta")} />
        <PrimaryAction label="Open to everyone" disabled={mode.data === "open"} onPress={() => set("open")} />
      </View>
      {msg && <Text variant="meta">{msg}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: StyleSheet.hairlineWidth, minHeight: 48, padding: SPACE.sm, fontFamily: FONT.sans, fontSize: 13.5, outlineStyle: "none" } as never,
});
