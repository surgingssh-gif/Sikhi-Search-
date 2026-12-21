/**
 * The Discussions database, tested against real Postgres (PGlite) with a
 * small stand-in for Supabase's auth schema: the migration is applied as is,
 * and every check runs as the "authenticated" or "anon" role, so the
 * row-level security policies and grants are what decide the outcome.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS = ["20261221000001_discussions.sql", "20261221000002_moderation.sql"].map((f) => path.join(__dirname, "../../../supabase/migrations", f));

const AUTH_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public to anon, authenticated, service_role;
`;

const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";
const MOD = "00000000-0000-4000-8000-00000000000c";
const ADMIN = "00000000-0000-4000-8000-00000000000d";
const UNVERIFIED = "00000000-0000-4000-8000-00000000000e";

let db: PGlite;

/** Runs SQL as a signed-in user (or anon when uid is null), the way Supabase's API would. */
async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${uid ? "authenticated" : "anon"};`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role;");
  }
}
/** As the database owner: what the moderation service (service role) does. */
const service = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const fails = async (p: Promise<unknown>, message: RegExp) => expect(p).rejects.toThrow(message);
const approve = (table: "discussions" | "replies", id: string) => service(`update public.${table} set status = 'approved' where id = $1`, [id]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(AUTH_STUB);
  for (const m of MIGRATIONS) await db.exec(await readFile(m, "utf8"));
  for (const [id, confirmed] of [[ALICE, true], [BOB, true], [MOD, true], [ADMIN, true], [UNVERIFIED, false]] as const)
    await service(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, ${confirmed ? "now()" : "null"})`, [id, `${id.slice(-1)}@example.test`]);
  await as(ALICE, "select public.save_profile('alice', 'Alice K')");
  await as(BOB, "select public.save_profile('bob')");
  await as(MOD, "select public.save_profile('mod_one')");
  await as(ADMIN, "select public.save_profile('admin_one')");
  await as(UNVERIFIED, "select public.save_profile('newcomer')");
  await service(`update public.profiles set role = 'moderator' where id = $1`, [MOD]);
  await service(`update public.profiles set role = 'admin' where id = $1`, [ADMIN]);
}, 60_000);

describe("Discussions database", () => {
  it("keeps posting off until an administrator opens it, and beta lets in only beta members", async () => {
    await fails(as(ALICE, "select public.start_discussion('general', 'A question about the calendar', 'Hello')"), /not open for posting/);
    await fails(as(ALICE, "select public.set_posting_mode('open')"), /Administrators only/);
    await as(ADMIN, "select public.set_posting_mode('beta')");
    await fails(as(ALICE, "select public.start_discussion('general', 'A question about the calendar', 'Hello')"), /not open for posting/);
    await fails(as(BOB, "select public.set_role($1, 'admin')", [BOB]), /Administrators only/);
    await as(ADMIN, "select public.set_role($1, 'member', true)", [ALICE]);
    const [row] = await as<{ id: string }>(ALICE, "select public.start_discussion('general', 'A question about the calendar', 'Hello') as id");
    expect(row!.id).toMatch(/[0-9a-f-]{36}/);
    await as(ADMIN, "select public.set_posting_mode('open')");
  });

  it("requires a verified email address, and nobody writes tables directly", async () => {
    await fails(as(UNVERIFIED, "select public.start_discussion('general', 'Unverified person posting', 'Hello')"), /Verify your email/);
    await fails(as(null, "select public.start_discussion('general', 'Anonymous person posting', 'Hello')"), /permission denied/);
    await fails(as(ALICE, "insert into public.discussions (author_id, category, title, body, status) values ($1, 'general', 'Sneaking in directly', 'x', 'approved')", [ALICE]), /permission denied/);
    await fails(as(ALICE, "update public.profiles set role = 'admin' where id = $1", [ALICE]), /permission denied/);
    await fails(as(ALICE, "insert into public.audit_log (action) values ('forged')"), /permission denied/);
  });

  it("hides a pending post from everyone but its author and moderators until it is approved", async () => {
    const [{ id }] = (await as<{ id: string }>(BOB, "select public.start_discussion('punjab', 'Water levels in Punjab this year', 'What are people seeing?') as id")) as [{ id: string }];
    expect(await as(ALICE, "select id from public.discussions where id = $1", [id])).toHaveLength(0);
    expect(await as(null, "select id from public.discussions where id = $1", [id])).toHaveLength(0);
    expect(await as(BOB, "select status from public.discussions where id = $1", [id])).toEqual([{ status: "pending" }]);
    expect(await as(MOD, "select id from public.discussions where id = $1", [id])).toHaveLength(1);
    await approve("discussions", id);
    expect(await as(null, "select title from public.discussion_list where id = $1", [id])).toEqual([{ title: "Water levels in Punjab this year" }]);
  });

  it("makes exactly one discussion per article, even when two people start it at once", async () => {
    const article = JSON.stringify({ headline: "UK rules out kirpan ban", kicker: "Rights", image: null, published: "2026-12-20", url: "/issue/2026-12-20/uk-kirpan" });
    const [a, b] = await Promise.all([
      as<{ id: string }>(ALICE, "select public.start_article_discussion('2026-12-20/uk-kirpan', $1::jsonb, 'diaspora', 'First thoughts') as id", [article]),
      as<{ id: string }>(BOB, "select public.start_article_discussion('2026-12-20/uk-kirpan', $1::jsonb, 'diaspora', 'Also first') as id", [article]),
    ]);
    expect(a[0]!.id).toBe(b[0]!.id);
    expect(await service("select count(*)::int as n from public.discussions where article_key = '2026-12-20/uk-kirpan'")).toEqual([{ n: 1 }]);
    await fails(as(ALICE, "select public.start_article_discussion('not a key', $1::jsonb, 'general', 'x')", [article]), /article_key/);
  });

  it("threads replies, counts only approved ones, notifies, and respects locks and slow mode", async () => {
    const [{ id: did }] = (await as<{ id: string }>(ALICE, "select public.start_discussion('history', 'Sources on the Misl period', 'Which books?') as id")) as [{ id: string }];
    await fails(as(BOB, "select public.post_reply($1, null, 'Before approval')", [did]), /not open/);
    await approve("discussions", did);
    const [{ id: r1 }] = (await as<{ id: string }>(BOB, "select public.post_reply($1, null, 'Try the Panth Prakash.') as id", [did])) as [{ id: string }];
    expect(await service("select reply_count from public.discussions where id = $1", [did])).toEqual([{ reply_count: 0 }]);
    await approve("replies", r1);
    expect(await service("select reply_count from public.discussions where id = $1", [did])).toEqual([{ reply_count: 1 }]);
    expect(await as(ALICE, "select kind from public.notifications where reply_id = $1", [r1])).toEqual([{ kind: "reply" }]);
    // Bob cannot read Alice's notifications.
    expect(await as(BOB, "select id from public.notifications where user_id = $1", [ALICE])).toHaveLength(0);
    const [{ id: r2 }] = (await as<{ id: string }>(ALICE, "select public.post_reply($1, $2, 'Thank you.') as id", [did, r1])) as [{ id: string }];
    expect(await service("select depth from public.replies where id = $1", [r2])).toEqual([{ depth: 1 }]);
    await fails(as(ALICE, "select public.post_reply($1, null, 'Too quickly again')", [did]), /wait a few seconds/);
    await fails(as(ALICE, "select public.set_discussion_controls($1, true, true)", [did]), /Moderators only/);
    await as(MOD, "select public.set_discussion_controls($1, true, true)", [did]);
    await fails(as(BOB, "select public.post_reply($1, null, 'After locking')", [did]), /locked/);
    expect(await service("select action from public.audit_log where target_id = $1", [did])).toEqual([{ action: "discussion.controls" }]);
  });

  it("allows one upvote per person, private bookmarks and follows", async () => {
    const [{ id }] = (await as<{ id: string }>(ALICE, "select public.start_discussion('culture', 'Punjabi poetry worth reading', 'Recommendations?') as id")) as [{ id: string }];
    await approve("discussions", id);
    expect(await as(BOB, "select public.toggle_vote('discussion', $1) as v", [id])).toEqual([{ v: true }]);
    expect(await service("select score from public.discussions where id = $1", [id])).toEqual([{ score: 1 }]);
    expect(await as(BOB, "select public.toggle_vote('discussion', $1) as v", [id])).toEqual([{ v: false }]);
    expect(await service("select score from public.discussions where id = $1", [id])).toEqual([{ score: 0 }]);
    await as(BOB, "select public.set_bookmark($1, true)", [id]);
    expect(await as(BOB, "select discussion_id from public.bookmarks")).toHaveLength(1);
    expect(await as(ALICE, "select discussion_id from public.bookmarks where user_id = $1", [BOB])).toHaveLength(0);
  });

  it("lets authors edit (back to moderation) and delete only their own posts", async () => {
    const [{ id }] = (await as<{ id: string }>(ALICE, "select public.start_discussion('general', 'Editing and deleting a post', 'First version') as id")) as [{ id: string }];
    await approve("discussions", id);
    await fails(as(BOB, "select public.edit_post('discussion', $1, null, 'Hijacked')", [id]), /only edit your own/);
    await as(ALICE, "select public.edit_post('discussion', $1, null, 'Second version')", [id]);
    expect(await service("select status, body from public.discussions where id = $1", [id])).toEqual([{ status: "pending", body: "Second version" }]);
    await fails(as(BOB, "select public.delete_post('discussion', $1)", [id]), /only delete your own/);
    await as(ALICE, "select public.delete_post('discussion', $1)", [id]);
    expect(await as(null, "select id from public.discussion_list where id = $1", [id])).toHaveLength(0);
  });

  it("takes reports, and lets moderators decide with written reasons, recorded in the audit log", async () => {
    const [{ id }] = (await as<{ id: string }>(BOB, "select public.start_discussion('politics', 'A post that gets reported', 'Text') as id")) as [{ id: string }];
    await approve("discussions", id);
    await as(ALICE, "select public.report('discussion', $1, 'harassment', 'Targets a member')", [id]);
    expect(await as(BOB, "select id from public.reports")).toHaveLength(0);
    expect(await as(MOD, "select reason from public.reports where target_id = $1", [id])).toEqual([{ reason: "harassment" }]);
    await fails(as(ALICE, "select public.moderate('discussion', $1, 'BLOCK', 'Not a moderator here')", [id]), /Moderators only/);
    await fails(as(MOD, "select public.moderate('discussion', $1, 'BLOCK', 'short')", [id]), /short reason/);
    await as(MOD, "select public.moderate('discussion', $1, 'BLOCK', 'Targeted harassment of another member', 'harassment')", [id]);
    expect(await service("select status from public.discussions where id = $1", [id])).toEqual([{ status: "blocked" }]);
    expect(await as(BOB, "select kind from public.notifications where discussion_id = $1", [id])).toEqual([{ kind: "moderation" }]);
    expect(await service("select status from public.reports where target_id = $1", [id])).toEqual([{ status: "actioned" }]);
    expect(await as(MOD, "select id from public.audit_log")).toHaveLength(0); // the audit log is for administrators
    expect((await as(ADMIN, "select action from public.audit_log where target_id = $1", [id])).map((r) => r.action)).toContain("moderate.block");
    // The author can appeal, once.
    await as(BOB, "select public.appeal('This was a misunderstanding, please look again.', 'discussion', $1)", [id]);
    await fails(as(BOB, "select public.appeal('Again, please look at this.', 'discussion', $1)", [id]), /already have an open appeal/);
  });

  it("enforces suspensions and bans, with bans for administrators only", async () => {
    await fails(as(MOD, "select public.restrict_account($1, 'ban', 'Repeated threats against members')", [BOB]), /Only administrators can ban/);
    await as(MOD, "select public.restrict_account($1, 'suspension', 'Repeated personal attacks', 3)", [BOB]);
    await fails(as(BOB, "select public.start_discussion('general', 'Posting while suspended', 'x')"), /cannot post/);
    const [{ id }] = (await as<{ id: number }>(BOB, "select id from public.account_restrictions")) as [{ id: number }];
    await as(MOD, "select public.lift_restriction($1, 'Served the suspension early')", [id]);
    const [{ id: d }] = (await as<{ id: string }>(BOB, "select public.start_discussion('general', 'Back after the suspension', 'x') as id")) as [{ id: string }];
    expect(d).toBeTruthy();
  });

  it("never exposes email addresses, and keeps profiles private beyond the public fields", async () => {
    await fails(as(null, "select * from auth.users"), /permission denied/);
    await fails(as(BOB, "select email from auth.users"), /permission denied/);
    const cols = Object.keys((await as(null, "select * from public.public_profiles limit 1"))[0] ?? {});
    expect(cols).not.toContain("email");
    expect(cols).not.toContain("is_minor");
    expect(await as(BOB, "select id from public.profiles where id = $1", [ALICE])).toHaveLength(0);
    // A new or changed display name is not shown publicly until screened.
    expect(await as(null, "select display_name from public.public_profiles where username = 'alice'")).toEqual([{ display_name: null }]);
  });

  it("refuses taken usernames and keeps younger users' history private", async () => {
    await fails(as(BOB, "select public.save_profile('ALICE')"), /taken/);
    await as(BOB, "select public.save_profile('bob', null, null, null, true, true)");
    expect(await as(BOB, "select public_history, is_minor from public.profiles where id = $1", [BOB])).toEqual([{ public_history: false, is_minor: true }]);
  });

  it("anonymises a deleted account but keeps the threads readable", async () => {
    const [{ id }] = (await as<{ id: string }>(ALICE, "select public.start_discussion('general', 'Leaving soon, a farewell post', 'Bye') as id")) as [{ id: string }];
    await as(ALICE, "select public.delete_my_profile()");
    expect(await service("select author_id from public.discussions where id = $1", [id])).toEqual([{ author_id: null }]);
    expect(await service("select username like 'deleted_%' as gone, display_name from public.profiles where id = $1", [ALICE])).toEqual([{ gone: true, display_name: null }]);
  });

  it("shows the moderation queue and flagged accounts to moderators only", async () => {
    await fails(as(BOB, "select * from public.moderation_queue()"), /Moderators only/);
    await fails(as(BOB, "select * from public.flagged_accounts()"), /Moderators only/);
    await fails(as(BOB, "select public.account_overview($1)", [ALICE]), /Moderators only/);
    const queue = await as<{ target_type: string; status: string }>(MOD, "select target_type, status from public.moderation_queue()");
    expect(queue.length).toBeGreaterThan(0);
    expect(queue.every((q) => ["pending", "review", "approved", "blocked"].includes(q.status))).toBe(true);
    const overview = await as<{ o: Record<string, unknown> }>(MOD, "select public.account_overview($1) as o", [BOB]);
    expect(JSON.stringify(overview[0]!.o)).not.toMatch(/@example\.test/);
  });

  it("strips zero-width characters used to slip past moderation, and limits links", async () => {
    expect(await service("select public.clean_text($1) as t", ["ha\u200Bte\u0007 "])).toEqual([{ t: "hate" }]);
    const links = Array.from({ length: 7 }, (_, n) => `https://spam.example/${n}`).join(" ");
    await fails(as(MOD, "select public.restrict_account($1, 'warning', 'Just a warning for testing')", [UNVERIFIED]).then(() => as(BOB, "select public.start_discussion('general', 'Many many links here', $1)", [links])), /Too many links/);
  });
});
