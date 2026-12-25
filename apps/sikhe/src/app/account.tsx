import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { DiscussionList, DiscussionsClosed, Head, PrimaryAction, TextAction } from "@/components/Discussions";
import { Avatar } from "@/components/Avatar";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Loading } from "@/components/ui";
import { useWaiting } from "@/components/Newsroom";
import { ago, messageOf, useDiscussionActions, useMyProfile, useSession, type DiscussionSummary, type Profile } from "@/lib/discussions";
import { AVATARS } from "@/lib/avatars";
import { KIND_WORDS, pageHref, pageKind, useSavedPages, type PageKind } from "@/lib/pages";
import { linkNotice, safeNext, type LinkNotice } from "@/lib/signin";
import { authRedirect, googleSignIn, discussionsEnabled, discussionsMode, supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme";
import { FONT, SPACE } from "@/theme/tokens";

/**
 * Sign in, and everything about your account: profile, notifications,
 * privacy, blocked people, appeals, and deleting the account. Nothing here
 * asks for a real name, religion, politics or location.
 */
export default function AccountScreen() {
  if (!discussionsEnabled) return <Screen masthead title="Account"><DiscussionsClosed /></Screen>;
  return <Account />;
}

function Account() {
  const { session, ready, uid, verified } = useSession();
  const profile = useMyProfile(uid);
  const params = useLocalSearchParams<{ next?: string; join?: string; code?: string; error?: string; error_code?: string; reset?: string }>();
  const next = safeNext(params.next);
  // Signed in with a username: back to where they were about to join in.
  const back = !!session && !!profile.data && !!next;
  useEffect(() => {
    if (back) router.replace(next as never);
  }, [back, next]);
  if (!ready || back) return <Screen masthead title="Account"><Loading /></Screen>;
  return (
    <Screen masthead title={session && profile.data ? "Your profile" : "Account"} width={760}>
      {!session ? (
        <SignIn join={params.join === "1"} next={next} notice={linkNotice(params)} />
      ) : profile.isPending ? (
        <Loading />
      ) : !profile.data ? (
        <ProfileForm uid={uid!} profile={null} first />
      ) : (
        <Signed uid={uid!} email={session.user.email ?? ""} verified={verified} profile={profile.data} />
      )}
    </Screen>
  );
}

// ——— signing in ———

function Field({ label, value, onChange, secure, placeholder, auto }: { label: string; value: string; onChange: (v: string) => void; secure?: boolean; placeholder?: string; auto?: "email" | "password" | "username" | "new-password" }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text variant="label">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        placeholder={placeholder}
        placeholderTextColor={colors.inkFaint}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={auto}
        accessibilityLabel={label}
        style={[styles.field, { borderColor: colors.line, color: colors.ink }]}
      />
    </View>
  );
}

function SignIn({ join, next, notice }: { join: boolean; next: string | null; notice: LinkNotice | null }) {
  const { colors } = useTheme();
  const [mode, setMode] = useState<"in" | "up" | "reset">(notice?.start ?? (join ? "up" : "in"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sb = supabase()!;
  const run = async (f: () => Promise<{ error: { message: string } | null }>, ok?: string) => {
    setBusy(true);
    setError(null);
    setNote(null);
    const { error: e } = await f();
    setBusy(false);
    if (e)
      setError(
        /invalid login/i.test(e.message)
          ? "That email and password don't match an account. New here? Choose Create an account."
          : /not confirmed/i.test(e.message)
            ? "This email isn't confirmed yet. Open the link we sent you, or choose Create an account to get a new one."
            : messageOf(e),
      );
    else if (ok) setNote(ok);
  };
  return (
    <View style={{ gap: SPACE.lg, maxWidth: 420 }}>
      {notice && (
        <View style={{ backgroundColor: colors.sunken, padding: SPACE.md, gap: 2 }}>
          <Text variant="body" style={{ fontFamily: FONT.sansBold }}>{notice.title}</Text>
          <Text variant="body">{notice.body}</Text>
        </View>
      )}
      {!notice && <Text variant="body">
        Anyone can read Sikhe. A free account lets you save articles, and post, reply and vote in Discussions.{discussionsMode === "beta" ? " During the private beta, only invited members can post." : ""}
      </Text>}
      <View style={{ flexDirection: "row", gap: SPACE.lg }}>
        <TextAction label="Sign in" active={mode === "in"} onPress={() => setMode("in")} />
        <TextAction label="Create an account" active={mode === "up"} onPress={() => setMode("up")} />
        <TextAction label="Forgot password" active={mode === "reset"} onPress={() => setMode("reset")} />
      </View>
      <Field label="Email" value={email} onChange={setEmail} auto="email" placeholder="you@example.com" />
      {mode !== "reset" && <Field label="Password" value={password} onChange={setPassword} secure auto={mode === "up" ? "new-password" : "password"} placeholder={mode === "up" ? "At least 10 characters" : ""} />}
      {mode === "in" && <PrimaryAction label={busy ? "Signing in…" : "Sign in"} disabled={busy || !email || !password} onPress={() => run(() => sb.auth.signInWithPassword({ email: email.trim(), password }))} />}
      {mode === "up" && (
        <PrimaryAction
          label={busy ? "Creating…" : "Create account"}
          disabled={busy || !email || password.length < 10}
          onPress={() => run(() => sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: authRedirect(next ? `/account?next=${encodeURIComponent(next)}` : "/account") } }), "Check your email, and your spam folder, and open the link we sent. If it opens in another app or browser, sign in there with this password. Then choose a username.")}
        />
      )}
      {mode === "reset" && (
        <PrimaryAction label={busy ? "Sending…" : "Send reset link"} disabled={busy || !email} onPress={() => run(() => sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirect("/account?reset=1") }), "If that address has an account, a reset link is on its way.")} />
      )}
      {googleSignIn && (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: SPACE.lg }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => run(() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: authRedirect() } }))}
            style={{ borderWidth: 1, borderColor: colors.line, paddingVertical: 9, alignItems: "center" }}
          >
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, color: colors.ink }}>Continue with Google</Text>
          </Pressable>
        </View>
      )}
      {note && <Text variant="small" color="inkSoft" accessibilityLiveRegion="polite">{note}</Text>}
      {error && <Text variant="small" style={{ color: colors.danger }} accessibilityLiveRegion="polite">{error}</Text>}
      <Text variant="meta" color="inkFaint">
        Your email address is never shown to anyone. You don&apos;t need to give your real name, religion, politics or location.
      </Text>
    </View>
  );
}

// ——— the signed-in account ———

function Signed({ uid, email, verified, profile }: { uid: string; email: string; verified: boolean; profile: Profile }) {
  const waiting = useWaiting(profile.role === "admin");
  const { colors } = useTheme();
  const qc = useQueryClient();
  const sb = supabase()!;
  const [tab, setTab] = useState<"saved" | "activity" | "notifications" | "profile" | "privacy">("saved");
  const [password, setPassword] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const resetting = typeof window !== "undefined" && /reset=1/.test(window.location?.search ?? "");
  return (
    <View style={{ gap: SPACE.xl }}>
      <View style={{ flexDirection: "row", gap: SPACE.lg, alignItems: "center" }}>
        <Avatar name={profile.display_name || profile.username} picture={profile.avatar_url} size={84} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={{ fontFamily: FONT.display, fontSize: 26, lineHeight: 31 }}>{profile.display_name || profile.username}</Text>
          <Text variant="meta" color="inkFaint">
            @{profile.username} · joined {new Date(profile.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" })}{profile.role !== "member" ? ` · ${profile.role}` : ""}
          </Text>
          {profile.bio ? <Text variant="small">{profile.bio}</Text> : null}
          <TextAction label={profile.avatar_url ? "Change your picture or name" : "Choose a picture"} onPress={() => setTab("profile")} />
        </View>
      </View>
      <View style={{ gap: 4 }}>
        <Text variant="meta" color="inkFaint">{email} (only you see this)</Text>
        {!verified && <Text variant="small" style={{ color: colors.danger }}>Verify your email address to post: use the link we sent you.</Text>}
        {profile.moderation_status !== "approved" && <Text variant="meta" color="inkSoft">Your name and bio are shown to others once checked against the guidelines.</Text>}
      </View>
      {resetting && (
        <View style={{ gap: SPACE.sm, maxWidth: 420 }}>
          <Field label="New password" value={password} onChange={setPassword} secure auto="new-password" />
          <PrimaryAction label="Set new password" disabled={password.length < 10} onPress={async () => { const { error } = await sb.auth.updateUser({ password }); setNote(error ? messageOf(error) : "Password changed."); }} />
          {note && <Text variant="small">{note}</Text>}
        </View>
      )}
      <View style={{ flexDirection: "row", columnGap: SPACE.lg, rowGap: SPACE.sm, flexWrap: "wrap" }}>
        <TextAction label="Saved" active={tab === "saved"} onPress={() => setTab("saved")} />
        <TextAction label="Your discussions" active={tab === "activity"} onPress={() => setTab("activity")} />
        <TextAction label="Notifications" active={tab === "notifications"} onPress={() => setTab("notifications")} />
        <TextAction label="Edit profile" active={tab === "profile"} onPress={() => setTab("profile")} />
        <TextAction label="Privacy and safety" active={tab === "privacy"} onPress={() => setTab("privacy")} />
        {profile.role === "moderator" && <TextAction label="Moderation ›" onPress={() => router.push("/admin")} />}
        {profile.role === "admin" && <TextAction label={waiting.data ? `Admin: ${waiting.data} to approve ›` : "Admin ›"} onPress={() => router.push("/admin")} />}
        <TextAction label="Sign out" onPress={async () => { await sb.auth.signOut(); qc.clear(); }} />
      </View>
      {tab === "saved" && <Saved uid={uid} />}
      {tab === "activity" && <Activity uid={uid} />}
      {tab === "notifications" && <Notifications uid={uid} />}
      {tab === "profile" && <ProfileForm uid={uid} profile={profile} />}
      {tab === "privacy" && <Privacy uid={uid} profile={profile} />}
    </View>
  );
}

const GROUPS: PageKind[] = ["story", "history", "shabad"];

/** Everything kept for later: stories, history, shabads and discussions. */
function Saved({ uid }: { uid: string }) {
  const { colors } = useTheme();
  const sb = supabase()!;
  const pages = useSavedPages(uid);
  const { savePage } = useDiscussionActions();
  const saved = useQuery({
    queryKey: ["my-saved", uid],
    queryFn: async () => {
      const { data: b, error } = await sb.from("bookmarks").select("discussion_id").eq("user_id", uid);
      if (error) throw error;
      const ids = (b ?? []).map((x) => x.discussion_id as string);
      if (!ids.length) return [];
      const { data, error: e2 } = await sb.from("discussion_list").select("*").in("id", ids);
      if (e2) throw e2;
      return data as DiscussionSummary[];
    },
  });
  if (pages.isPending || saved.isPending) return <Loading />;
  if (pages.error) return <Text variant="small" style={{ color: colors.danger }}>Your saved pages couldn&apos;t be loaded. Try again in a moment.</Text>;
  if (!pages.data?.length && !saved.data?.length)
    return (
      <View style={{ gap: SPACE.sm }}>
        <Text variant="body">Nothing saved yet. Press Save at the top of any article, shabad or history page to keep it here.</Text>
        <TextAction label="Read today's news ›" onPress={() => router.push("/")} />
      </View>
    );
  return (
    <View style={{ gap: SPACE.xl }}>
      <Text variant="meta" color="inkFaint">Only you can see what you save.</Text>
      {GROUPS.map((kind) => {
        const items = (pages.data ?? []).filter((p) => pageKind(p.page_key) === kind);
        if (!items.length) return null;
        return (
          <View key={kind}>
            <Head title={KIND_WORDS[kind].group} />
            {items.map((p, i) => (
              <View key={p.page_key} style={{ flexDirection: "row", alignItems: "baseline", gap: SPACE.lg, paddingVertical: SPACE.md, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.line }}>
                <Pressable accessibilityRole="link" onPress={() => router.push(pageHref(p.page_key))} style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: FONT.headline, fontSize: 17, lineHeight: 23, color: colors.ink }}>{p.title}</Text>
                  <Text variant="meta" color="inkFaint">Saved {ago(p.created_at)}</Text>
                </Pressable>
                <TextAction label="Remove" accessibilityLabel={`Remove ${p.title}`} disabled={savePage.isPending} onPress={() => savePage.mutate({ key: p.page_key, title: p.title, on: false })} />
              </View>
            ))}
          </View>
        );
      })}
      {saved.data?.length ? (
        <View style={{ gap: SPACE.xs }}>
          <Head title="Discussions" />
          <DiscussionList items={saved.data} empty="" />
        </View>
      ) : null}
    </View>
  );
}

function Activity({ uid }: { uid: string }) {
  const sb = supabase()!;
  const mine = useQuery({
    queryKey: ["my-discussions", uid],
    queryFn: async () => {
      const { data, error } = await sb.from("discussion_list").select("*").eq("author_id", uid).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data as DiscussionSummary[];
    },
  });
  return (
    <View style={{ gap: SPACE.xl }}>
      <View style={{ gap: SPACE.xs }}>
        <Head title="Discussions you started" note="Including any still waiting for review, which only you can see" />
        {mine.isPending ? <Loading /> : <DiscussionList items={mine.data ?? []} empty="You haven't started any discussions." />}
      </View>
    </View>
  );
}

function Notifications({ uid }: { uid: string }) {
  const { colors } = useTheme();
  const sb = supabase()!;
  const q = useQuery({
    queryKey: ["notifications", uid],
    queryFn: async () => {
      const { data, error } = await sb.from("notifications").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data as { id: number; kind: string; discussion_id: string | null; message: string | null; read_at: string | null; created_at: string }[];
    },
  });
  useEffect(() => {
    if (q.data?.some((n) => !n.read_at)) sb.rpc("mark_notifications_read", { p_ids: null }).then(() => undefined);
  }, [q.data, sb]);
  if (q.isPending) return <Loading />;
  if (!q.data?.length) return <Text variant="small" color="inkFaint">No notifications yet.</Text>;
  const text = (n: (typeof q.data)[number]) =>
    n.message ?? (n.kind === "reply" ? "Someone replied to you." : n.kind === "followed_activity" ? "New reply in a discussion you follow." : "Update on your account.");
  return (
    <View>
      {q.data.map((n, i) => (
        <Pressable key={n.id} disabled={!n.discussion_id} onPress={() => n.discussion_id && router.push(`/discussions/${n.discussion_id}`)} style={{ paddingVertical: SPACE.sm, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.line }}>
          <Text variant="small" color={n.read_at ? "inkSoft" : "ink"} style={{ fontFamily: n.read_at ? FONT.serif : FONT.serifBold }}>{text(n)}</Text>
          <Text variant="meta" color="inkFaint">{ago(n.created_at)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Choose one of Sikhe's pictures, or keep your first letter. */
function PicturePicker({ name, value, onChange }: { name: string; value: string | null; onChange: (v: string | null) => void }) {
  const { colors } = useTheme();
  const options = [{ key: null as string | null, label: "Your first letter" }, ...AVATARS.map((a) => ({ key: `sikhe:${a.id}` as string | null, label: a.label as string }))];
  return (
    <View style={{ gap: SPACE.sm }}>
      <Text variant="label">Your picture</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {options.map((o) => {
          const on = value === o.key;
          return (
            <Pressable key={o.label} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} onPress={() => onChange(o.key)} style={{ padding: 3, borderWidth: 2, borderRadius: 34, borderColor: on ? colors.accent : "transparent" }}>
              <Avatar name={name} picture={o.key} size={54} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ProfileForm({ uid, profile, first }: { uid: string; profile: Profile | null; first?: boolean }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [username, setUsername] = useState(profile?.username ?? "");
  const [name, setName] = useState(profile?.display_name ?? "");
  const [avatar, setAvatar] = useState<string | null>(profile?.avatar_url ?? null);
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const valid = /^[a-z0-9_]{3,24}$/.test(username.toLowerCase());
  return (
    <View style={{ gap: SPACE.lg, maxWidth: 460 }}>
      {first && <Text variant="body">Choose a username to finish setting up. It&apos;s how you&apos;re shown in discussions.</Text>}
      <Field label="Username" value={username} onChange={(v) => setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24))} auto="username" placeholder="3–24 letters, numbers or _" />
      <Field label="Display name (optional)" value={name} onChange={(v) => setName(v.slice(0, 50))} placeholder="If you add one, everyone sees it instead of your username" />
      <PicturePicker name={name || username || "you"} value={avatar} onChange={setAvatar} />
      <View style={{ gap: 4 }}>
        <Text variant="label">About you (optional)</Text>
        <TextInput value={bio} onChangeText={(v) => setBio(v.slice(0, 300))} multiline style={[styles.field, { minHeight: 70, borderColor: colors.line, color: colors.ink }]} accessibilityLabel="About you" />
      </View>
      <PrimaryAction
        label="Save"
        disabled={!valid}
        onPress={async () => {
          setErr(null);
          setMsg(null);
          const { error } = await supabase()!.rpc("save_profile", { p_username: username, p_display_name: name || null, p_avatar_url: avatar, p_bio: bio || null });
          if (error) setErr(messageOf(error));
          else {
            setMsg("Saved.");
            qc.invalidateQueries({ queryKey: ["profile", uid] });
          }
        }}
      />
      {msg && <Text variant="small">{msg}</Text>}
      {err && <Text variant="small" style={{ color: colors.danger }}>{err}</Text>}
    </View>
  );
}

function Privacy({ uid, profile }: { uid: string; profile: Profile }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const sb = supabase()!;
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const blocked = useQuery({
    queryKey: ["blocks", uid],
    queryFn: async () => {
      const [b, m] = await Promise.all([sb.from("blocks").select("blocked_id"), sb.from("mutes").select("muted_id")]);
      const ids = [...(b.data ?? []).map((x) => x.blocked_id as string), ...(m.data ?? []).map((x) => x.muted_id as string)];
      const { data } = ids.length ? await sb.from("public_profiles").select("id, username").in("id", ids) : { data: [] };
      const name = new Map((data ?? []).map((p) => [p.id as string, p.username as string]));
      return { blocks: (b.data ?? []).map((x) => ({ id: x.blocked_id as string, name: name.get(x.blocked_id as string) })), mutes: (m.data ?? []).map((x) => ({ id: x.muted_id as string, name: name.get(x.muted_id as string) })) };
    },
  });
  const restrictions = useQuery({
    queryKey: ["restrictions", uid],
    queryFn: async () => {
      const { data } = await sb.from("account_restrictions").select("*").eq("user_id", uid).is("lifted_at", null).order("starts_at", { ascending: false });
      return (data ?? []) as { id: number; kind: string; reason: string; ends_at: string | null }[];
    },
  });
  const save = async (patch: Record<string, unknown>) => {
    const { error } = await sb.rpc("save_profile", { p_username: profile.username, p_display_name: profile.display_name, p_avatar_url: profile.avatar_url, p_bio: profile.bio, ...patch });
    if (error) setErr(messageOf(error));
    qc.invalidateQueries({ queryKey: ["profile", uid] });
  };
  const Toggle = ({ label, on, onPress, note }: { label: string; on: boolean; onPress: () => void; note?: string }) => (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} style={{ flexDirection: "row", gap: SPACE.md, alignItems: "flex-start" }}>
      <View style={{ width: 14, height: 14, marginTop: 3, borderWidth: 1, borderColor: colors.ink, backgroundColor: on ? colors.ink : "transparent" }} />
      <View style={{ flex: 1 }}>
        <Text variant="small" color="ink">{label}</Text>
        {note && <Text variant="meta" color="inkFaint">{note}</Text>}
      </View>
    </Pressable>
  );
  return (
    <View style={{ gap: SPACE.xl, maxWidth: 560 }}>
      <View style={{ gap: SPACE.md }}>
        <Head title="Notifications" />
        <Toggle label="Replies to my posts" on={profile.notify_replies} onPress={() => save({ p_notify_replies: !profile.notify_replies })} />
        <Toggle label="New replies in discussions I follow" on={profile.notify_followed} onPress={() => save({ p_notify_followed: !profile.notify_followed })} />
      </View>
      <View style={{ gap: SPACE.md }}>
        <Head title="Privacy" />
        <Toggle label="Show my discussion history on my profile" on={profile.public_history} onPress={() => !profile.is_minor && save({ p_public_history: !profile.public_history })} note={profile.is_minor ? "Always private for members under 18." : "Off by default."} />
        <Toggle label="I am under 18" on={profile.is_minor} onPress={() => save({ p_is_minor: !profile.is_minor })} note="Optional. Keeps your history private and applies the strictest settings." />
      </View>
      <View style={{ gap: SPACE.sm }}>
        <Head title="Blocked and muted" note="Blocked people can't reply to your discussions; muted people don't notify you." />
        {[...(blocked.data?.blocks ?? []).map((b) => ({ ...b, kind: "block" as const })), ...(blocked.data?.mutes ?? []).map((m) => ({ ...m, kind: "mute" as const }))].map((p) => (
          <View key={p.kind + p.id} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="small">@{p.name ?? "member"} · {p.kind === "block" ? "blocked" : "muted"}</Text>
            <TextAction label="Undo" onPress={async () => { await sb.rpc(p.kind === "block" ? "set_block" : "set_mute", { p_user: p.id, p_on: false }); blocked.refetch(); }} />
          </View>
        ))}
        {!blocked.data?.blocks.length && !blocked.data?.mutes.length && <Text variant="small" color="inkFaint">Nobody.</Text>}
      </View>
      {!!restrictions.data?.length && (
        <View style={{ gap: SPACE.sm }}>
          <Head title="Restrictions on your account" />
          {restrictions.data.map((r) => (
            <AppealRow key={r.id} restriction={r} />
          ))}
        </View>
      )}
      <View style={{ gap: SPACE.sm }}>
        <Head title="Delete your account" />
        <Text variant="small">
          This removes your sign-in, profile, everything you saved, follows and notifications. Your posts stay as &quot;[deleted]&quot; so conversations still make sense. It can&apos;t be undone.
        </Text>
        <Field label='Type "delete" to confirm' value={confirm} onChange={setConfirm} />
        <PrimaryAction
          label="Delete my account"
          disabled={confirm.trim().toLowerCase() !== "delete"}
          onPress={async () => {
            setErr(null);
            const { error } = await sb.functions.invoke("delete-account", { method: "POST" });
            if (error) return setErr(messageOf(error));
            await sb.auth.signOut();
            qc.clear();
            router.replace("/");
          }}
        />
      </View>
      {err && <Text variant="small" style={{ color: colors.danger }}>{err}</Text>}
    </View>
  );
}

function AppealRow({ restriction }: { restriction: { id: number; kind: string; reason: string; ends_at: string | null } }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" color="ink">
        {restriction.kind.replace("_", " ")}: {restriction.reason}
        {restriction.ends_at ? ` (until ${new Date(restriction.ends_at).toLocaleDateString()})` : ""}
      </Text>
      {open ? (
        <View style={{ gap: 6 }}>
          <TextInput value={text} onChangeText={(t) => setText(t.slice(0, 2000))} multiline placeholder="Why should a moderator look again?" placeholderTextColor={colors.inkFaint} style={[styles.field, { minHeight: 70, borderColor: colors.line, color: colors.ink }]} />
          <PrimaryAction label="Send appeal" disabled={text.trim().length < 10} onPress={async () => { const { error } = await supabase()!.rpc("appeal", { p_body: text, p_restriction: restriction.id }); setMsg(error ? messageOf(error) : "Appeal sent. A moderator will reply in your notifications."); setOpen(false); }} />
        </View>
      ) : (
        <TextAction label="Appeal" onPress={() => setOpen(true)} />
      )}
      {msg && <Text variant="meta">{msg}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: SPACE.md, paddingVertical: 9, fontFamily: FONT.sans, fontSize: 14.5, outlineStyle: "none" } as never,
});
