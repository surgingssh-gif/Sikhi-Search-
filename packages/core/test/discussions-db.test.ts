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

const MIGRATIONS = ["20261221000001_discussions.sql", "20261221000002_moderation.sql", "20261224000003_topics.sql", "20261224000004_community.sql", "20261224000005_worker_secret.sql", "20261224000006_worker_access.sql", "20261225000007_profiles_and_pages.sql", "20261225000008_newsroom.sql"].map((f) => path.join(__dirname, "../../../supabase/migrations", f));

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
const CARA = "00000000-0000-4000-8000-0000000000c1";
const DEV = "d1000000-0000-4000-8000-0000000000d1";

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
  for (const [id, confirmed] of [[ALICE, true], [BOB, true], [MOD, true], [ADMIN, true], [UNVERIFIED, false], [CARA, true], [DEV, true]] as const)
    await service(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, ${confirmed ? "now()" : "null"})`, [id, `${id.slice(-1)}@example.test`]);
  await as(ALICE, "select public.save_profile('alice', 'Alice K')");
  await as(BOB, "select public.save_profile('bob')");
  await as(MOD, "select public.save_profile('mod_one')");
  await as(ADMIN, "select public.save_profile('admin_one')");
  await as(UNVERIFIED, "select public.save_profile('newcomer')");
  await as(CARA, "select public.save_profile('cara')");
  await as(DEV, "select public.save_profile('dev_one')");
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

  it("lets members create topics by posting, public only once a post in them is approved", async () => {
    const start = async (uid: string, topic: string, title: string) => (await as<{ id: string }>(uid, "select public.start_discussion('politics', $1, 'What do people think?', $2) as id", [title, topic]))[0]!.id;
    const a = await start(CARA, "The Nijjar case", "Will there ever be a trial?");
    expect(await as(null, "select name from public.topic_list")).toHaveLength(0);
    expect(await as(DEV, "select name from public.topics where key = 'nijjar case'")).toHaveLength(0);
    expect(await as(MOD, "select title from public.moderation_queue() where target_id = $1", [a])).toEqual([{ title: "Will there ever be a trial? (topic: The Nijjar case)" }]);
    // The same name in another spelling is the same topic, and takes the topic's subject.
    const [b] = await as<{ id: string }>(DEV, "select public.start_discussion('general', 'Secret evidence in the trial', 'Text', '  NIJJAR   case! ') as id");
    await approve("discussions", b!.id);
    expect(await as(null, "select name, category, discussion_count::int as n from public.topic_list")).toEqual([{ name: "The Nijjar case", category: "politics", n: 1 }]);
    expect(await as(null, "select category, topic_name from public.discussion_list where id = $1", [b!.id])).toEqual([{ category: "politics", topic_name: "The Nijjar case" }]);
    await approve("discussions", a);
    expect(await as(null, "select discussion_count::int as n from public.topic_list")).toEqual([{ n: 2 }]);
    // Near matches are offered; the creator is never shown.
    expect((await as<{ name: string }>(null, "select name from public.similar_topics('Hardeep Nijjar')")).map((t) => t.name)).toEqual(["The Nijjar case"]);
    expect(await as(null, "select name from public.similar_topics('100%')")).toHaveLength(0);
    await fails(as(DEV, "select created_by from public.topics"), /permission denied/);
    // A topic goes with its posts.
    await service("update public.discussions set status = 'blocked' where topic_id is not null");
    expect(await as(null, "select name from public.topic_list")).toHaveLength(0);
    await service("update public.discussions set status = 'approved' where topic_id is not null");
  });

  it("keeps Gurmukhi topic names whole, and refuses bad names, floods and direct writes", async () => {
    expect(await service("select public.topic_key('ਨਿਤਨੇਮ ਦੀ ਬਾਣੀ') as k")).toEqual([{ k: "ਨਿਤਨੇਮ ਦੀ ਬਾਣੀ" }]);
    const start = (topic: string) => as(DEV, "select public.start_discussion('sikhi', 'A question for everyone', 'Text', $1)", [topic]);
    await fails(start("x".repeat(41)), /2 to 40/);
    await fails(start("!!!"), /2 to 40/);
    await fails(start("https://spam.example"), /cannot be a link/);
    for (const t of ["Nitnem", "ਕੀਰਤਨ", "Langar seva"]) await start(t);
    await fails(start("A fourth new one"), /most new topics allowed today/);
    await start("nitnem"); // an existing topic is still fine
    await fails(as(DEV, "insert into public.topics (name, key, category, status) values ('Sneaky', 'sneaky', 'general', 'approved')"), /permission denied/);
    await fails(as(DEV, "select public.resolve_topic($1, 'Sneaky', 'general')", [DEV]), /permission denied/);
    await fails(as(null, "select public.start_discussion('sikhi', 'Anonymous person posting', 'Hello', 'Nitnem')"), /permission denied/);
  });

  it("ranks trending by how many different people replied lately, not by how many replies", async () => {
    const ids: string[] = [];
    for (const title of ["Two people going back and forth", "Several people taking part"])
      ids.push((await service<{ id: string }>("insert into public.discussions (author_id, category, title, body, status) values ($1, 'general', $2, 'x', 'approved') returning id", [MOD, title]))[0]!.id);
    const reply = (d: string, who: string, hours: number) => service(`insert into public.replies (discussion_id, author_id, body, status, created_at) values ($1, $2, 'x', 'approved', now() - make_interval(hours => $3))`, [d, who, hours]);
    for (let n = 0; n < 10; n++) await reply(ids[0]!, n % 2 ? BOB : DEV, 1);
    for (const who of [BOB, DEV, CARA, ADMIN]) await reply(ids[1]!, who, 2);
    const rows = await as<{ id: string; people: number; replies: number }>(null, "select id, people_48h::int as people, replies_48h::int as replies from public.discussion_list where id = any($1) order by trend desc", [ids]);
    expect(rows).toEqual([{ id: ids[1], people: 4, replies: 4 }, { id: ids[0], people: 2, replies: 10 }]);
    await service("update public.replies set created_at = now() - interval '3 days' where discussion_id = $1", [ids[1]]);
    expect(await as(null, "select trend from public.discussion_list where id = $1", [ids[1]])).toEqual([{ trend: 0 }]);
  });

  it("lets people follow topics privately, and only moderators merge, rename or remove them", async () => {
    const id = async (key: string) => (await service<{ id: string }>("select id from public.topics where key = $1", [key]))[0]!.id;
    await service("update public.discussions set status = 'approved' where topic_id is not null");
    const [nijjar, nitnem, langar] = [await id("nijjar case"), await id("nitnem"), await id("langar seva")];
    await as(DEV, "select public.set_topic_follow($1, true)", [langar]);
    expect(await as(BOB, "select topic_id from public.topic_follows")).toHaveLength(0);
    await fails(as(null, "select public.set_topic_follow($1, true)", [langar]), /permission denied/);
    await fails(as(DEV, "select public.edit_topic($1, 'I would like it gone', p_remove => true)", [nijjar]), /Moderators only/);
    await fails(as(MOD, "select public.edit_topic($1, 'no', p_remove => true)", [nijjar]), /short reason/);
    await as(MOD, "select public.edit_topic($1, 'Same thing as Nitnem here', p_merge_into => $2)", [langar, nitnem]);
    expect(await as(DEV, "select topic_id from public.topic_follows")).toEqual([{ topic_id: nitnem }]);
    // The merged name now leads to the topic it was merged into.
    const [d] = await as<{ id: string }>(MOD, "select public.start_discussion('general', 'Posting under the old name', 'x', 'Langar Seva') as id");
    expect(await service("select topic_id from public.discussions where id = $1", [d!.id])).toEqual([{ topic_id: nitnem }]);
    await as(MOD, "select public.edit_topic($1, 'Clearer name for readers', p_name => 'Bhai Hardeep Singh Nijjar')", [nijjar]);
    expect((await as<{ name: string }>(null, "select name from public.similar_topics('the Nijjar case')")).map((t) => t.name)).toEqual(["Bhai Hardeep Singh Nijjar"]);
    await as(MOD, "select public.edit_topic($1, 'Taken down as a test here', p_remove => true)", [nijjar]);
    await fails(as(MOD, "select public.start_discussion('general', 'Bringing it back again', 'x', 'Bhai Hardeep Singh Nijjar')"), /not available/);
    expect((await as(ADMIN, "select action from public.audit_log where action = 'topic.edit'")).length).toBe(3);
    // Deleting an account forgets which topics it created and followed.
    await as(DEV, "select public.delete_my_profile()");
    expect(await service("select id from public.topics where created_by = $1", [DEV])).toHaveLength(0);
    expect(await service("select topic_id from public.topic_follows where user_id = $1", [DEV])).toHaveLength(0);
  });

  it("runs polls with one private vote each, and shows the split only after voting", async () => {
    const start = (poll: unknown) => as<{ id: string }>(CARA, "select public.start_discussion('punjab', 'What should Punjab fix first?', 'Tell us why', 'Punjab priorities', $1::jsonb) as id", [JSON.stringify(poll)]);
    await fails(start(["Only one"]), /2 to 5 options/);
    await fails(start(["Water", " water "]), /are the same/);
    await fails(start(["Water", "https://spam.example"]), /without links/);
    const id = (await start(["Water", "Jobs", "Drugs"]))[0]!.id;
    const vote = (who: string | null, n: number) => as(who, "select public.vote_poll($1, $2)", [id, n]);
    const poll = async (who: string | null) => (await as<{ poll: Record<string, unknown> | null }>(who, "select poll from public.discussion_list where id = $1", [id]))[0]?.poll;
    await fails(vote(BOB, 1), /Not found/); // still waiting to be checked
    expect(await as(BOB, "select public.poll_of($1) as p", [id])).toEqual([{ p: null }]);
    expect((await as<{ body: string }>(MOD, "select body from public.moderation_queue() where target_id = $1", [id]))[0]!.body).toContain("Poll: Water / Jobs / Drugs");
    await approve("discussions", id);
    await fails(vote(null, 1), /permission denied/);
    await fails(vote(UNVERIFIED, 1), /Verify your email/);
    await fails(vote(BOB, 4), /Pick one/);
    await vote(BOB, 1);
    await vote(BOB, 2);
    await vote(ADMIN, 2);
    expect(await poll(BOB)).toMatchObject({ mine: 2, votes: 2, counts: [0, 2, 0] });
    expect(await poll(null)).toMatchObject({ mine: null, votes: 2, counts: null });
    await fails(as(BOB, "select * from public.poll_votes"), /permission denied/);
    await service("update public.polls set closes_at = now() - interval '1 minute' where discussion_id = $1", [id]);
    await fails(vote(CARA, 1), /has closed/);
    expect(await poll(null)).toMatchObject({ counts: [0, 2, 0] });
  });

  it("counts members and what is new without showing who joined, and lets moderators describe a topic", async () => {
    const [t] = await service<{ id: string }>("select id from public.topics where key = 'punjab priorities'");
    await as(BOB, "select public.set_topic_follow($1, true)", [t!.id]);
    await as(ADMIN, "select public.set_topic_follow($1, true)", [t!.id]);
    expect(await as(null, "select member_count::int as n from public.topic_list where id = $1", [t!.id])).toEqual([{ n: 2 }]);
    expect(await as(CARA, "select * from public.topic_follows where topic_id = $1", [t!.id])).toHaveLength(0);
    await service("update public.topic_follows set seen_at = now() - interval '1 day' where topic_id = $1", [t!.id]);
    expect(await as(BOB, "select name, fresh::int as fresh from public.my_topics()")).toEqual([{ name: "Punjab priorities", fresh: 1 }]);
    await as(BOB, "select public.mark_topic_seen($1)", [t!.id]);
    expect(await as(BOB, "select fresh::int as fresh from public.my_topics()")).toEqual([{ fresh: 0 }]);
    expect(await as(ADMIN, "select fresh::int as fresh from public.my_topics()")).toEqual([{ fresh: 1 }]);
    await fails(as(null, "select * from public.my_topics()"), /permission denied/);
    await fails(as(CARA, "select public.describe_topic($1, 'Mine now')", [t!.id]), /Moderators only/);
    await as(MOD, "select public.describe_topic($1, 'What Punjab needs, from people who know it.', 'Link a source.')", [t!.id]);
    expect(await as(null, "select about, rules from public.topic_list where id = $1", [t!.id])).toEqual([{ about: "What Punjab needs, from people who know it.", rules: "Link a source." }]);
  });

  it("shows the most upvoted reply with a post, lifts joined topics, and leaves out muted people", async () => {
    const [t] = await service<{ id: string }>("select id from public.topics where key = 'punjab priorities'");
    const [d] = await service<{ id: string }>("select id from public.discussions where topic_id = $1", [t!.id]);
    const add = async (who: string, body: string, score: number, status = "approved") => service("insert into public.replies (discussion_id, author_id, body, status, score) values ($1, $2, $3, $4, $5)", [d!.id, who, body, status, score]);
    const top = async (who: string | null) => (await as<{ b: string | null }>(who, "select top_reply ->> 'body' as b from public.discussion_list where id = $1", [d!.id]))[0]?.b;
    await add(MOD, "Nobody upvoted this", 0);
    expect(await top(null)).toBeNull();
    await add(ADMIN, "Water first", 5);
    await add(MOD, "Jobs first", 3);
    await add(MOD, "Held back", 99, "review");
    expect(await top(null)).toBe("Water first");
    await as(BOB, "select public.set_mute($1, true)", [ADMIN]);
    expect(await top(BOB)).toBe("Jobs first");
    await as(BOB, "select public.set_mute($1, true)", [CARA]);
    expect(await top(BOB)).toBeUndefined();
    await as(BOB, "select public.set_mute($1, false)", [CARA]);
    const rank = async (who: string | null) => (await as<{ f: number }>(who, "select for_you as f from public.discussion_list where id = $1", [d!.id]))[0]!.f;
    expect(await rank(BOB)).toBeGreaterThan((await rank(null)) + 2);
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

  it("gives the moderation worker just enough access to screen posts, and no more", async () => {
    const worker = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
      await db.exec("reset role; set role service_role;");
      try {
        return (await db.query<T>(sql, params)).rows;
      } finally {
        await db.exec("reset role;");
      }
    };
    const [{ id }] = (await as<{ id: string }>(CARA, "select public.start_discussion('culture', 'A post for the worker to read', 'Hello', 'Worker access') as id")) as [{ id: string }];
    expect(await worker("select d.body, t.name from public.discussions d join public.topics t on t.id = d.topic_id left join public.polls p on p.discussion_id = d.id where d.id = $1", [id])).toEqual([{ body: "Hello", name: "Worker access" }]);
    await worker("insert into public.moderation_decisions (target_type, target_id, source, decision, category, confidence, explanation, recommended_action, model, cost_usd) values ('discussion', $1, 'ai', 'APPROVE', 'none', 0.9, 'Fine', 'publish', 'test', 0.001)", [id]);
    await worker("update public.discussions set status = 'approved', status_reason = null where id = $1", [id]);
    expect(await as(null, "select title from public.discussion_list where id = $1", [id])).toHaveLength(1);
    for (const t of ["reports", "app_settings", "replies", "profiles"]) await worker(`select 1 from public.${t} limit 1`);
    await fails(worker("update public.discussions set body = 'Changed' where id = $1", [id]), /permission denied/);
    await fails(worker("update public.profiles set role = 'admin' where id = $1", [CARA]), /permission denied/);
    await fails(worker("select * from public.poll_votes"), /permission denied/);
  });
});

describe("Profiles, saved pages and page discussions", () => {
  const ESHA = "e5000000-0000-4000-8000-0000000000e5";
  const FATEH = "fa000000-0000-4000-8000-0000000000fa";
  beforeAll(async () => {
    for (const [id, name] of [[ESHA, "esha_k"], [FATEH, "fateh_s"]] as const) {
      await service("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())", [id, `${name}@example.test`]);
      await as(id, `select public.save_profile('${name}')`);
    }
    await as(ADMIN, "select public.set_posting_mode('open')");
  });

  it("has one discussion for a shabad, a dated event or a history article, and no other kind of page", async () => {
    const page = JSON.stringify({ headline: "Ang 722: O foolish soul-bride, why are you so proud?", kicker: "Gurbani", image: null, published: "", url: "" });
    for (const key of ["shabad/2735", "history/saragarhi", "article/Hari_Singh_Nalwa"]) {
      const start = (who: string) => as<{ id: string }>(who, "select public.start_article_discussion($1, $2::jsonb, 'sikhi', 'What does this mean to you?') as id", [key, page]);
      const first = (await start(ESHA))[0]!.id;
      expect((await start(FATEH))[0]!.id).toBe(first);
    }
    for (const key of ["shabad/0", "shabad/abc", "https://evil.example/x", "history/../admin", "article/two words"])
      await fails(as(ESHA, "select public.start_article_discussion($1, $2::jsonb, 'sikhi', 'x')", [key, page]), /article_key/);
  });

  it("keeps saved pages private to the person who saved them", async () => {
    await as(ESHA, "select public.set_saved_page('2026-12-20/uk-kirpan', 'UK rules out kirpan ban', true)");
    await as(ESHA, "select public.set_saved_page('2026-12-20/uk-kirpan', 'UK rules out kirpan ban', true)");
    await as(ESHA, "select public.set_saved_page('shabad/2735', 'Ang 722', true)");
    expect(await as(ESHA, "select page_key from public.saved_pages order by page_key")).toEqual([{ page_key: "2026-12-20/uk-kirpan" }, { page_key: "shabad/2735" }]);
    expect(await as(FATEH, "select * from public.saved_pages")).toHaveLength(0);
    expect(await as(MOD, "select * from public.saved_pages")).toHaveLength(0);
    await fails(as(null, "select * from public.saved_pages"), /permission denied/);
    await fails(as(null, "select public.set_saved_page('shabad/1', 'x', true)"), /permission denied/);
    await fails(as(ESHA, "insert into public.saved_pages (user_id, page_key, title) values ($1, 'shabad/1', 'x')", [ESHA]), /permission denied/);
    await fails(as(ESHA, "select public.set_saved_page('javascript:alert(1)', 'x', true)"), /saved_pages_page_key_check/);
    await as(ESHA, "select public.set_saved_page('shabad/2735', 'Ang 722', false)");
    expect(await as(ESHA, "select page_key from public.saved_pages")).toEqual([{ page_key: "2026-12-20/uk-kirpan" }]);
  });

  it("takes only Sikhe's own pictures, without hiding a name that was already approved", async () => {
    await service("update public.profiles set moderation_status = 'approved' where id = $1", [FATEH]);
    await as(FATEH, "select public.save_profile('fateh_s', null, 'sikhe:lotus')");
    expect(await as(null, "select avatar_url from public.public_profiles where id = $1", [FATEH])).toEqual([{ avatar_url: "sikhe:lotus" }]);
    expect(await service("select moderation_status from public.profiles where id = $1", [FATEH])).toEqual([{ moderation_status: "approved" }]);
    await as(FATEH, "select public.save_profile('fateh_s', 'New Name', 'sikhe:lotus')");
    expect(await service("select moderation_status from public.profiles where id = $1", [FATEH])).toEqual([{ moderation_status: "pending" }]);
    await fails(as(FATEH, "select public.save_profile('fateh_s', null, 'https://example.com/me.png')"), /avatar_url/);
  });

  it("forgets saved pages when an account is deleted", async () => {
    await as(ESHA, "select public.delete_my_profile()");
    expect(await service("select * from public.saved_pages where user_id = $1", [ESHA])).toHaveLength(0);
  });
});

describe("The newsroom", () => {
  let key = "";
  const story = (slug: string) => ({ kind: "article", slug, position: 0, payload: { slug, headline: `About ${slug}` }, flags: ["Check this"] });
  const save = (k: string, date: string, drafts: object[], run: object | null = null) =>
    as<{ n: number }>(null, "select public.newsroom_save($1, $2, $3::jsonb, $4::jsonb) as n", [k, date, JSON.stringify(drafts), run && JSON.stringify(run)]).then((r) => r[0]!.n);
  const read = async (k = key) => (await as<{ s: { days: string[]; drafts: { id: number; slug: string; status: string; kind: string; payload: { v?: number } }[] } }>(null, "select public.newsroom_read($1) as s", [k]))[0]!.s;
  const day = new Date().toISOString().slice(0, 10);

  it("gives a key only to an administrator, and keeps only its fingerprint", async () => {
    await fails(as(ALICE, "select public.make_newsroom_key()"), /Administrators only/);
    await fails(as(MOD, "select public.make_newsroom_key()"), /Administrators only/);
    await fails(as(null, "select public.make_newsroom_key()"), /permission denied/);
    key = (await as<{ k: string }>(ADMIN, "select public.make_newsroom_key() as k"))[0]!.k;
    expect(key.length).toBeGreaterThan(70);
    expect(JSON.stringify(await service("select * from public.newsroom_key"))).not.toContain(key);
    await fails(as(ADMIN, "select * from public.newsroom_key"), /permission denied/);
  });

  it("lets in nobody without the key", async () => {
    for (const bad of ["", "wrong", key + "x"]) {
      await fails(read(bad), /newsroom key/);
      await fails(save(bad, day, [story("x")]), /newsroom key/);
    }
    await fails(as(null, "select * from public.drafts"), /permission denied/);
    await fails(as(null, "select public.decide_draft(1, true)"), /permission denied/);
  });

  it("saves a day once, always as pending, seen only by administrators", async () => {
    const sneaky = { ...story("first"), status: "approved" };
    expect(await save(key, day, [sneaky, story("second")], { cost: 1.2, log: "notes" })).toBe(2);
    expect(await save(key, day, [story("third")], { cost: 1 })).toBe(0);
    const state = await read();
    expect(state.days).toEqual([day]);
    expect(state.drafts.map((d) => [d.slug, d.status])).toEqual([["first", "pending"], ["second", "pending"]]);
    expect(await as(ALICE, "select * from public.drafts")).toHaveLength(0);
    expect(await as(MOD, "select * from public.drafts")).toHaveLength(0);
    expect(await as(ADMIN, "select slug from public.drafts")).toHaveLength(2);
    await fails(as(ADMIN, "update public.drafts set status = 'approved'"), /permission denied/);
  });

  it("lets only an administrator edit and decide, and never overwrites a decision", async () => {
    const [first, second] = (await read()).drafts;
    await fails(as(MOD, "select public.decide_draft($1, true)", [first!.id]), /Administrators only/);
    await fails(as(MOD, "select public.edit_draft($1, '{}')", [first!.id]), /Administrators only/);
    await as(ADMIN, "select public.edit_draft($1, $2::jsonb)", [first!.id, JSON.stringify({ slug: "first", headline: "Better" })]);
    await as(ADMIN, "select public.decide_draft($1, true)", [first!.id]);
    await fails(as(ADMIN, "select public.edit_draft($1, '{}')", [first!.id]), /still waiting/);
    // Written again on request: the undecided one goes, the approved one stays as it was edited.
    await save(key, day, [story("first"), story("fourth")], { cost: 1, again: true });
    const after = (await read()).drafts;
    expect(after.map((d) => [d.slug, d.status])).toEqual([["first", "approved"], ["fourth", "pending"]]);
    expect(after[0]!.payload).toMatchObject({ headline: "Better" });
    await fails(as(ADMIN, "select public.decide_draft($1, true)", [second!.id]), /is gone/);
    expect(await service("select 1 from public.audit_log where action in ('draft.approve', 'draft.edit')")).toHaveLength(2);
  });

  it("keeps one waiting week, and one waiting update for each ongoing story", async () => {
    const update = (kind: string, slug: string, v: number) => ({ kind, slug, payload: { v } });
    await save(key, day, [update("topic", "nijjar", 1), update("topic", "bill-21", 1), update("week", "week", 1)]);
    await save(key, day, [update("topic", "nijjar", 2), update("week", "week", 2)]);
    const waiting = (await read()).drafts.filter((d) => d.kind === "topic" || d.kind === "week");
    expect(waiting.map((d) => [d.slug, d.payload.v])).toEqual([["bill-21", 1], ["nijjar", 2], ["week", 2]]);
  });

  it("stops an old key working when a new one is made", async () => {
    const old = key;
    key = (await as<{ k: string }>(ADMIN, "select public.make_newsroom_key() as k"))[0]!.k;
    await fails(read(old), /newsroom key/);
    expect((await read()).days).toEqual([day]);
  });
});
