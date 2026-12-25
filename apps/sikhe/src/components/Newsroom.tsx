import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, StyleSheet, TextInput, View } from "react-native";
import { Head, PrimaryAction, TextAction } from "@/components/Discussions";
import { Text } from "@/components/Text";
import { ErrorState, Loading } from "@/components/ui";
import { ago, messageOf } from "@/lib/discussions";
import { draftFields, withFields, type DraftField, type DraftRow } from "@/lib/drafts";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

/** How many drafts wait for a decision. Only an administrator's sign-in is told: for anyone else it is 0. */
export function useWaiting(admin: boolean) {
  return useQuery({
    queryKey: ["drafts-waiting"],
    enabled: admin,
    queryFn: async () => {
      const { count, error } = await supabase()!.from("drafts").select("id", { count: "exact" }).eq("status", "pending").limit(1);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/** Everything written for the site that nobody has approved yet, and what was decided lately. */
export function Drafts() {
  const sb = supabase()!;
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["drafts"],
    queryFn: async () => {
      const { data, error } = await sb.from("drafts").select("*").order("issue_date", { ascending: false }).order("position").limit(150);
      if (error) throw error;
      return data as DraftRow[];
    },
  });
  const [error, setError] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["drafts"] });
    qc.invalidateQueries({ queryKey: ["drafts-waiting"] });
  };
  const decide = async (ids: number[], approve: boolean) => {
    setError(null);
    for (const id of ids) {
      const { error: e } = await sb.rpc("decide_draft", { p_id: id, p_approve: approve });
      if (e) setError(messageOf(e));
    }
    refresh();
  };
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState message={messageOf(q.error)} onRetry={() => q.refetch()} />;
  const waiting = q.data.filter((d) => d.status === "pending");
  const of = (kind: DraftRow["kind"]) => waiting.filter((d) => d.kind === kind);
  const decided = q.data.filter((d) => d.status !== "pending").sort((a, b) => b.decided_at!.localeCompare(a.decided_at!)).slice(0, 30);
  const group = (title: string, note: string, rows: DraftRow[]) =>
    rows.length > 0 && (
      <View style={{ gap: SPACE.md }}>
        <Head title={title} note={note} />
        {rows.map((d) => (
          <Draft key={d.id} draft={d} onDecide={(a) => decide([d.id], a)} onSaved={refresh} />
        ))}
      </View>
    );
  const briefs = of("brief");
  return (
    <View style={{ gap: SPACE.xxl }}>
      <Text variant="small" color="inkSoft">
        Nothing here is on the site. What you approve goes live the next time the site updates, usually within an hour or two.
      </Text>
      {error && <Text variant="meta" color="danger">{error}</Text>}
      {!waiting.length && <Text variant="small" color="inkFaint">Nothing waiting. New stories are written each morning.</Text>}
      {group("Stories", `${of("article").length} to read`, of("article"))}
      {group("In Brief", `${briefs.length} to read`, briefs)}
      {briefs.length > 1 && (
        <View style={{ flexDirection: "row" }}>
          <TextAction label={`I've read them: approve all ${briefs.length} briefs`} onPress={() => decide(briefs.map((b) => b.id), true)} />
        </View>
      )}
      {group("This Week", "The Weekly Briefing and why each story matters", of("week"))}
      {group("Ongoing stories", "New developments", of("topic"))}
      {decided.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          <Head title="Decided" note="Last 30" />
          {decided.map((d) => (
            <View key={d.id} style={{ flexDirection: "row", gap: SPACE.md, justifyContent: "space-between" }}>
              <Text variant="small" color="inkSoft" style={{ flex: 1 }} numberOfLines={1}>{titleOf(d)}</Text>
              <Text variant="meta" color="inkFaint">{d.status === "approved" ? "Approved" : "Not published"} · {ago(d.decided_at!)}</Text>
              {d.status === "rejected" && <TextAction label="Approve after all" onPress={() => decide([d.id], true)} />}
            </View>
          ))}
        </View>
      )}
      <NewsroomKey />
    </View>
  );
}

const dayOf = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
const titleOf = (d: DraftRow): string => (d.kind === "week" ? `The week to ${dayOf(d.payload.to)}` : d.kind === "topic" ? d.payload.name : d.payload.headline);

function Draft({ draft, onDecide, onSaved }: { draft: DraftRow; onDecide: (approve: boolean) => void; onSaved: () => void }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(draft.kind !== "article");
  const [fields, setFields] = useState<DraftField[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const p = draft.payload;
  const sources: { outlet: string; title: string; url: string }[] = draft.kind === "article" ? p.sources : draft.kind === "brief" ? [p.source] : draft.kind === "topic" ? p.updates[0]?.sources ?? [] : [];
  const save = async () => {
    setError(null);
    const { error: e } = await supabase()!.rpc("edit_draft", { p_id: draft.id, p_payload: withFields(p, fields!) });
    if (e) return setError(messageOf(e));
    setFields(null);
    onSaved();
  };
  return (
    <View style={{ gap: SPACE.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.md }}>
      <Text variant="meta" color="inkFaint">
        {[p.place ?? null, p.kicker ?? null, dayOf(draft.issue_date), draft.kind === "article" ? `${p.readMinutes} min read` : null, draft.edited ? "edited" : null].filter(Boolean).join(" · ")}
      </Text>
      <Text style={{ fontFamily: FONT.display, fontSize: draft.kind === "article" ? 22 : 18, lineHeight: draft.kind === "article" ? 28 : 24, color: colors.ink }}>{titleOf(draft)}</Text>
      {draft.kind === "article" && <Text variant="small" color="inkSoft">{p.dek}</Text>}
      {draft.flags.length > 0 && (
        <View style={{ borderLeftWidth: 2, borderLeftColor: colors.danger, paddingLeft: SPACE.sm, gap: 4 }}>
          <Text variant="meta" color="ink" style={{ fontFamily: FONT.sansBold }}>Check before approving</Text>
          {draft.flags.map((f) => <Text key={f} variant="small" color="ink">{f}</Text>)}
        </View>
      )}
      {open && !fields && (
        <View style={{ gap: SPACE.md, maxWidth: 680 }}>
          {draftFields(draft)
            .filter((f) => !["kicker", "place", "headline", "banner", "dek", "pullQuote"].includes(String(f.path[0])))
            .map((f) => (
              <View key={f.path.join(".")} style={{ gap: 2 }}>
                {(draft.kind === "week" || draft.kind === "topic" || f.path[0] === "keyPoints") && <Text variant="meta" color="inkFaint">{f.label}</Text>}
                <Text style={{ fontFamily: f.path.at(-1) === "subhead" ? FONT.sansBold : FONT.serif, fontSize: 16, lineHeight: 25, color: colors.ink }}>{f.text}</Text>
              </View>
            ))}
          {sources.length > 0 && (
            <View style={{ gap: 4 }}>
              <Text variant="meta" color="inkFaint">Sources</Text>
              {sources.map((s) => (
                <Text key={s.url} variant="small" color="accentInk" accessibilityRole="link" {...({ href: s.url, hrefAttrs: { target: "_blank", rel: "noopener noreferrer" } } as object)} onPress={(e) => { e.preventDefault?.(); void Linking.openURL(s.url); }}>
                  {`${s.outlet}: ${s.title}`}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}
      {fields && (
        <View style={{ gap: SPACE.md, maxWidth: 680 }}>
          <Text variant="small" color="inkSoft">Empty a paragraph to take it out. The original is kept in the audit log.</Text>
          {fields.map((f, n) => (
            <View key={f.path.join(".")} style={{ gap: 4 }}>
              <Text variant="meta" color="inkFaint">{f.label}</Text>
              <TextInput
                value={f.text}
                onChangeText={(text) => setFields(fields.map((x, i) => (i === n ? { ...x, text } : x)))}
                multiline
                accessibilityLabel={f.label}
                style={[styles.input, { borderColor: colors.line, color: colors.ink, minHeight: f.text.length > 90 ? Math.ceil(f.text.length / 60) * 25 + 24 : 44 }]}
              />
            </View>
          ))}
        </View>
      )}
      {error && <Text variant="meta" color="danger">{error}</Text>}
      <View style={{ flexDirection: "row", gap: SPACE.lg, flexWrap: "wrap", alignItems: "center", paddingVertical: SPACE.xs }}>
        {fields ? (
          <>
            <PrimaryAction label="Save changes" onPress={save} />
            <TextAction label="Cancel" onPress={() => setFields(null)} />
          </>
        ) : !open ? (
          <PrimaryAction label="Read it" onPress={() => setOpen(true)} />
        ) : (
          <>
            <PrimaryAction label="Approve" onPress={() => onDecide(true)} />
            <TextAction label="Edit" onPress={() => setFields(draftFields(draft))} />
            <TextAction label="Don't publish" danger onPress={() => onDecide(false)} />
            {draft.kind === "article" && <TextAction label="Close" onPress={() => setOpen(false)} />}
          </>
        )}
      </View>
    </View>
  );
}

/** The key the daily build uses to save drafts here. Shown once, to be put in GitHub. */
function NewsroomKey() {
  const { colors } = useTheme();
  const sb = supabase()!;
  const made = useQuery({ queryKey: ["newsroom-key"], queryFn: async () => (await sb.rpc("newsroom_key_made")).data as string | null });
  const [key, setKey] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const make = async () => {
    if (made.data && !sure) return setSure(true);
    const { data, error: e } = await sb.rpc("make_newsroom_key");
    if (e) return setError(messageOf(e));
    setKey(data as string);
    setSure(false);
    made.refetch();
  };
  return (
    <View style={{ gap: SPACE.sm }}>
      <Head title="Newsroom key" note={made.data ? `Made ${ago(made.data)}` : "Not made yet"} />
      <Text variant="small" color="inkSoft">
        The daily build needs this key to save drafts here. It can&apos;t approve anything. Make it once, then save it in GitHub as a repository secret named NEWSROOM_KEY.
      </Text>
      {key && (
        <View style={{ gap: 4 }}>
          <Text variant="small" color="ink">Copy it now. It won&apos;t be shown again.</Text>
          <TextInput value={key} readOnly selectTextOnFocus accessibilityLabel="Newsroom key" style={[styles.input, { borderColor: colors.line, color: colors.ink, minHeight: 44 }]} />
        </View>
      )}
      {sure && <Text variant="small" color="danger">The key in GitHub will stop working until you replace it with the new one.</Text>}
      <View style={{ flexDirection: "row", gap: SPACE.lg }}>
        <TextAction label={sure ? "Make a new key anyway" : made.data ? "Make a new key" : "Make a key"} danger={sure} onPress={make} />
        {sure && <TextAction label="Cancel" onPress={() => setSure(false)} />}
      </View>
      {error && <Text variant="meta" color="danger">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: StyleSheet.hairlineWidth, padding: SPACE.sm, fontFamily: FONT.sans, fontSize: 15, lineHeight: 23, outlineStyle: "none" } as never,
});
