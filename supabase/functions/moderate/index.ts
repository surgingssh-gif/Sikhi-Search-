/**
 * The moderation worker. Called every minute by the database's scheduler
 * (see the second migration) and right after someone posts. Each run:
 *   1. screens pending discussions, replies and profiles, oldest first;
 *   2. re-checks approved content that has new reports;
 *   3. records every decision, with its cost, in moderation_decisions.
 *
 * It holds the service-role key and the Anthropic key as function secrets;
 * neither ever reaches the app. Callers must show the password kept in the database's vault.
 * If Claude can't be reached or the day's budget is spent, posts stay pending
 * or go to people: nothing is published without a check.
 */
import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import { screen, statusFor, type ModerationResult, type Submission } from "../_shared/moderation.ts";

const BATCH = 25;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // Only the database's scheduler may call this: it alone knows the password, and the database checks it.
  const { data: allowed } = await db.rpc("is_worker_secret", { p_secret: req.headers.get("x-moderation-secret") ?? "" });
  if (allowed !== true) return new Response("Forbidden", { status: 403 });

  const budget = Number((await ok(db.from("app_settings").select("value").eq("key", "moderation_daily_budget_usd").single()))?.value ?? 2);
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const spentRows = (await ok(db.from("moderation_decisions").select("cost_usd").eq("source", "ai").gte("created_at", since))) ?? [];
  let spent = spentRows.reduce((s, r) => s + Number(r.cost_usd), 0);

  const record = async (type: "discussion" | "reply" | "profile", id: string, r: ModerationResult, cost: number, model: string | null) => {
    await ok(db.from("moderation_decisions").insert({
      target_type: type,
      target_id: id,
      source: r.source === "rule" ? "system" : "ai",
      decision: r.decision,
      category: r.category,
      confidence: r.confidence,
      explanation: r.explanation,
      recommended_action: r.recommended_action,
      model,
      cost_usd: cost,
    }));
    spent += cost;
  };

  /** Screens one item, or sends it to people when the model is unavailable or the budget is spent. */
  const judge = async (s: Submission): Promise<{ result: ModerationResult; cost: number; model: string | null } | null> => {
    if (!apiKey || spent >= budget) {
      return { result: { decision: "REVIEW", category: "none", confidence: 0, explanation: "Waiting for a person to check it.", recommended_action: "hold for a person", source: "rule" }, cost: 0, model: null };
    }
    try {
      return await screen(s, apiKey);
    } catch (e) {
      console.error("moderation call failed", String(e));
      return null; // leave it pending; the next run tries again
    }
  };

  let done = 0;
  // 1. Pending posts.
  const discussions = (await ok(db.from("discussions").select("id, title, body, category, topics(name), polls(options)").eq("status", "pending").is("deleted_at", null).order("created_at").limit(BATCH))) ?? [];
  for (const d of discussions) {
    const j = await judge({ kind: "discussion", title: d.title, body: d.body, category: d.category, topic: topicName(d.topics), poll: pollOptions(d.polls) });
    if (!j) continue;
    await record("discussion", d.id, j.result, j.cost, j.model);
    await ok(db.from("discussions").update({ status: statusFor(j.result), status_reason: j.result.decision === "APPROVE" ? null : j.result.explanation }).eq("id", d.id).eq("status", "pending"));
    done++;
  }
  const replies = (await ok(db.from("replies").select("id, body, parent_id, discussion_id").eq("status", "pending").is("deleted_at", null).order("created_at").limit(BATCH))) ?? [];
  for (const r of replies) {
    const parent = r.parent_id
      ? (await ok(db.from("replies").select("body").eq("id", r.parent_id).maybeSingle()))?.body
      : (await ok(db.from("discussions").select("title, body").eq("id", r.discussion_id).maybeSingle()));
    const context = typeof parent === "string" ? parent : parent ? `${parent.title}\n${parent.body}` : null;
    const j = await judge({ kind: "reply", body: r.body, context });
    if (!j) continue;
    await record("reply", r.id, j.result, j.cost, j.model);
    await ok(db.from("replies").update({ status: statusFor(j.result), status_reason: j.result.decision === "APPROVE" ? null : j.result.explanation }).eq("id", r.id).eq("status", "pending"));
    done++;
  }
  const profiles = (await ok(db.from("profiles").select("id, username, display_name, bio, avatar_url").eq("moderation_status", "pending").is("deleted_at", null).limit(BATCH))) ?? [];
  for (const p of profiles) {
    const j = await judge({ kind: "profile", title: p.display_name ?? p.username, body: `username: ${p.username}\ndisplay name: ${p.display_name ?? ""}\nbio: ${p.bio ?? ""}\npicture: ${p.avatar_url ?? ""}` });
    if (!j) continue;
    await record("profile", p.id, j.result, j.cost, j.model);
    await ok(db.from("profiles").update({ moderation_status: statusFor(j.result) }).eq("id", p.id));
    done++;
  }

  // 2. Approved content with reports that came in since its last decision: check again with the reports in view.
  const reports = (await ok(db.from("reports").select("target_type, target_id, reason, note, created_at").eq("status", "open").order("created_at").limit(100))) ?? [];
  const byTarget = new Map<string, typeof reports>();
  for (const r of reports) byTarget.set(`${r.target_type}:${r.target_id}`, [...(byTarget.get(`${r.target_type}:${r.target_id}`) ?? []), r]);
  for (const [key, rs] of byTarget) {
    const [type, id] = key.split(":") as ["discussion" | "reply" | "profile", string];
    const last = (await ok(db.from("moderation_decisions").select("created_at").eq("target_type", type).eq("target_id", id).order("created_at", { ascending: false }).limit(1)))?.[0];
    if (last && rs.every((r) => r.created_at < last.created_at)) continue;
    let s: Submission | null = null;
    if (type === "discussion") {
      const d = (await ok(db.from("discussions").select("title, body, category, status, topics(name), polls(options)").eq("id", id).maybeSingle()));
      if (d?.status === "approved") s = { kind: "discussion", title: d.title, body: d.body, category: d.category, topic: topicName(d.topics), poll: pollOptions(d.polls) };
    } else if (type === "reply") {
      const r = (await ok(db.from("replies").select("body, status").eq("id", id).maybeSingle()));
      if (r?.status === "approved") s = { kind: "reply", body: r.body };
    }
    if (!s) continue;
    s.reports = rs.map((r) => ({ reason: r.reason, note: r.note }));
    const j = await judge(s);
    if (!j) continue;
    await record(type, id, j.result, j.cost, j.model);
    // A reported post that now looks wrong comes down until a person looks; reports stay open for the moderators.
    if (j.result.decision !== "APPROVE") await ok(db.from(type === "discussion" ? "discussions" : "replies").update({ status: statusFor(j.result), status_reason: j.result.explanation }).eq("id", id));
    done++;
  }

  return Response.json({ screened: done, spent_today_usd: Number(spent.toFixed(4)), budget_usd: budget });
});

/** A query's rows, or an error that stops the run: a failed read must never look like "nothing to check". */
async function ok<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(`database: ${error.message}`);
  return data;
}

/** The name of the topic joined to a discussion (typed as a list, sent as one object). */
function topicName(t: unknown): string | null {
  const one = Array.isArray(t) ? t[0] : t;
  return (one as { name?: string } | null)?.name ?? null;
}

/** The options of the poll joined to a discussion, if it has one. */
function pollOptions(p: unknown): string[] | null {
  const one = Array.isArray(p) ? p[0] : p;
  return (one as { options?: string[] } | null)?.options ?? null;
}
