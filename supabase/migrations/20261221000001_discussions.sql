-- Sikhe Discussions: profiles, discussions, replies, votes, follows, bookmarks,
-- notifications, blocks and mutes, reports, moderation decisions, account
-- restrictions, appeals and an audit log.
--
-- Security model:
-- * Row-level security is on for every table. Signed-in users can READ what
--   the policies allow, but they never write to these tables directly: every
--   change goes through the SECURITY DEFINER functions below, which check
--   who is asking, whether they may post, rate limits, locks and slow mode.
-- * New posts start as 'pending' and are visible only to their author and to
--   moderators until the moderation service approves them. If moderation is
--   down, they stay pending: nothing is published unreviewed.
-- * Posting is off until an administrator changes app_settings.posting_mode
--   to 'beta' (only profiles with is_beta) or 'open'.
-- * Email addresses stay in auth.users and are never copied into public tables.

-- ------------------------------------------------------------------ types

create type public.content_status as enum ('pending', 'approved', 'review', 'blocked', 'removed');
create type public.target_type as enum ('discussion', 'reply', 'profile');
create type public.user_role as enum ('member', 'moderator', 'admin');
create type public.restriction_kind as enum ('warning', 'posting_hold', 'suspension', 'ban');
create type public.report_status as enum ('open', 'actioned', 'dismissed');
create type public.appeal_status as enum ('open', 'upheld', 'overturned');

-- ------------------------------------------------------------------ settings

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('posting_mode', '"off"'),            -- off | beta | open
  ('moderation_daily_budget_usd', '2'), -- the moderation service stops spending past this and holds posts for people
  ('limits', '{"discussions_per_day": 5, "replies_per_hour": 30, "reply_gap_seconds": 15, "reports_per_day": 20, "max_links": 5}');

-- ------------------------------------------------------------------ people

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text check (display_name is null or char_length(display_name) between 1 and 50),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  bio text check (bio is null or char_length(bio) <= 300),
  role public.user_role not null default 'member',
  is_beta boolean not null default false,
  -- Privacy-protective defaults: a profile's discussion history is private unless its owner shares it.
  public_history boolean not null default false,
  -- Self-declared, never required. When true, the strictest defaults apply (history private, no notifications from people they don't follow).
  is_minor boolean not null default false,
  notify_replies boolean not null default true,
  notify_followed boolean not null default true,
  moderation_status public.content_status not null default 'pending',
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint username_shape check (username ~ '^[a-z0-9_]{3,24}$')
);
create unique index profiles_username_key on public.profiles (lower(username));

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create table public.mutes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  muted_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, muted_id),
  check (user_id <> muted_id)
);

-- ------------------------------------------------------------------ discussions

create table public.categories (
  slug text primary key,
  name text not null,
  sort smallint not null
);
insert into public.categories (slug, name, sort) values
  ('sikhi', 'Sikhi', 1), ('punjab', 'Punjab', 2), ('diaspora', 'Diaspora', 3), ('politics', 'Politics', 4),
  ('history', 'History', 5), ('philosophy', 'Philosophy', 6), ('culture', 'Culture', 7), ('community', 'Community', 8),
  ('general', 'General', 9);

create table public.discussions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles (id) on delete set null,
  category text not null references public.categories (slug),
  title text not null check (char_length(title) between 8 and 160),
  body text not null check (char_length(body) between 1 and 10000),
  -- One canonical discussion per article: "YYYY-MM-DD/slug" of the article in the paper.
  article_key text unique check (article_key is null or article_key ~ '^\d{4}-\d{2}-\d{2}/[a-z0-9-]{1,80}$'),
  article jsonb, -- headline, kicker, image, published, url: a snapshot so the discussion reads on its own
  status public.content_status not null default 'pending',
  status_reason text,
  pinned boolean not null default false,
  locked boolean not null default false,
  slow_mode_seconds integer not null default 0 check (slow_mode_seconds between 0 and 86400),
  reply_count integer not null default 0,
  score integer not null default 0,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  search tsvector generated always as (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(body, ''))) stored
);
create index discussions_listing on public.discussions (status, pinned desc, last_activity_at desc) where deleted_at is null;
create index discussions_category on public.discussions (category, last_activity_at desc) where deleted_at is null;
create index discussions_author on public.discussions (author_id, created_at desc);
create index discussions_search on public.discussions using gin (search);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.discussions (id) on delete cascade,
  parent_id uuid references public.replies (id) on delete cascade,
  depth smallint not null default 0 check (depth between 0 and 4),
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 5000),
  status public.content_status not null default 'pending',
  status_reason text,
  score integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
create index replies_thread on public.replies (discussion_id, created_at);
create index replies_author on public.replies (author_id, created_at desc);
create index replies_parent on public.replies (parent_id);

create table public.votes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.target_type not null check (target_type in ('discussion', 'reply')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);
create index votes_target on public.votes (target_type, target_id);

create table public.follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  discussion_id uuid not null references public.discussions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, discussion_id)
);
create table public.bookmarks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  discussion_id uuid not null references public.discussions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, discussion_id)
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('reply', 'followed_activity', 'moderation', 'restriction', 'appeal')),
  discussion_id uuid references public.discussions (id) on delete cascade,
  reply_id uuid references public.replies (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  message text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_inbox on public.notifications (user_id, created_at desc);

-- ------------------------------------------------------------------ moderation

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references public.profiles (id) on delete set null,
  target_type public.target_type not null,
  target_id uuid not null,
  reason text not null check (reason in ('extremism', 'violence', 'threats', 'harassment', 'hate', 'doxxing', 'minors', 'graphic', 'impersonation', 'spam', 'other')),
  note text check (note is null or char_length(note) <= 1000),
  status public.report_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  resolution text,
  unique (reporter_id, target_type, target_id)
);
create index reports_open on public.reports (status, created_at);

-- Every decision about a piece of content, by the AI screen or a person.
create table public.moderation_decisions (
  id bigint generated always as identity primary key,
  target_type public.target_type not null,
  target_id uuid not null,
  source text not null check (source in ('ai', 'human', 'system')),
  decision text not null check (decision in ('APPROVE', 'REVIEW', 'BLOCK')),
  category text,
  confidence numeric(3, 2) check (confidence is null or confidence between 0 and 1),
  explanation text,
  recommended_action text,
  moderator_id uuid references public.profiles (id) on delete set null,
  reasoning text, -- required for a human override; documented reasoning
  model text,
  cost_usd numeric(8, 5) not null default 0,
  created_at timestamptz not null default now()
);
create index moderation_target on public.moderation_decisions (target_type, target_id, created_at desc);
create index moderation_day on public.moderation_decisions (created_at) where source = 'ai';

create table public.account_restrictions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.restriction_kind not null,
  reason text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz, -- null: until lifted (for a ban), or a warning that never expires
  lifted_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index restrictions_user on public.account_restrictions (user_id, starts_at desc);

create table public.appeals (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.target_type,
  target_id uuid,
  restriction_id bigint references public.account_restrictions (id) on delete cascade,
  body text not null check (char_length(body) between 10 and 2000),
  status public.appeal_status not null default 'open',
  decided_by uuid references public.profiles (id) on delete set null,
  decision_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- Append-only: there is no policy or function that updates or deletes it.
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_recent on public.audit_log (created_at desc);

-- ------------------------------------------------------------------ helpers

create or replace function public.setting(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select value from public.app_settings where key = k
$$;

create or replace function public.is_moderator(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and role in ('moderator', 'admin') and deleted_at is null)
$$;

create or replace function public.is_admin(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and role = 'admin' and deleted_at is null)
$$;

create or replace function public.audit(action text, target_type text, target_id text, detail jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, detail) values (auth.uid(), action, target_type, target_id, detail)
$$;

-- An active restriction of this kind (or worse) for a user.
create or replace function public.restricted(uid uuid, kinds public.restriction_kind[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.account_restrictions r
    where r.user_id = uid and r.kind = any (kinds) and r.lifted_at is null
      and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())
  )
$$;

-- Plain text only: strips control characters and zero-width marks used to hide words from moderation, and trims.
-- Posts are always rendered as text by the app (never as HTML), with links detected on display.
create or replace function public.clean_text(t text) returns text
language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(coalesce(t, ''), '[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u2060\uFEFF]', '', 'g'), '\n{4,}', E'\n\n\n', 'g'))
$$;

-- Who may post now, and why not. Raises a readable error when they may not.
create or replace function public.assert_may_post(uid uuid) returns void
language plpgsql stable security definer set search_path = public as $$
declare
  mode text := coalesce(public.setting('posting_mode') #>> '{}', 'off');
  p public.profiles;
begin
  if uid is null then raise exception 'Sign in to take part.' using errcode = '28000'; end if;
  select * into p from public.profiles where id = uid;
  if p.id is null or p.deleted_at is not null then raise exception 'Create a profile first.' using errcode = '28000'; end if;
  if not exists (select 1 from auth.users u where u.id = uid and u.email_confirmed_at is not null) then
    raise exception 'Verify your email address before posting.' using errcode = '28000';
  end if;
  if public.restricted(uid, array['ban', 'suspension', 'posting_hold']::public.restriction_kind[]) then
    raise exception 'Your account cannot post at the moment. You can appeal from your account page.' using errcode = '42501';
  end if;
  if p.role in ('moderator', 'admin') then return; end if;
  if mode = 'open' then return; end if;
  if mode = 'beta' and p.is_beta then return; end if;
  raise exception 'Discussions are not open for posting yet.' using errcode = '42501';
end $$;

-- How many links a text has: many links in one post is a spam signal.
create or replace function public.link_count(t text) returns integer
language sql immutable as $$
  select count(*)::integer from regexp_matches(coalesce(t, ''), 'https?://', 'g')
$$;

-- ------------------------------------------------------------------ profile functions

-- Creates or updates the signed-in user's profile. Username must be unique (case-insensitively).
create or replace function public.save_profile(p_username text, p_display_name text default null, p_avatar_url text default null, p_bio text default null,
  p_public_history boolean default null, p_is_minor boolean default null, p_notify_replies boolean default null, p_notify_followed boolean default null)
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  result public.profiles;
  minor boolean;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if public.restricted(uid, array['ban']::public.restriction_kind[]) then raise exception 'This account is banned.' using errcode = '42501'; end if;
  p_username := lower(btrim(p_username));
  if exists (select 1 from public.profiles where lower(username) = p_username and id <> uid) then
    raise exception 'That username is taken.' using errcode = '23505';
  end if;
  minor := coalesce(p_is_minor, (select is_minor from public.profiles where id = uid), false);
  insert into public.profiles (id, username, display_name, avatar_url, bio, public_history, is_minor, notify_replies, notify_followed)
  values (uid, p_username, nullif(btrim(public.clean_text(p_display_name)), ''), nullif(btrim(p_avatar_url), ''), nullif(public.clean_text(p_bio), ''),
          case when minor then false else coalesce(p_public_history, false) end, minor, coalesce(p_notify_replies, true), coalesce(p_notify_followed, true))
  on conflict (id) do update set
    username = excluded.username,
    display_name = excluded.display_name,
    avatar_url = excluded.avatar_url,
    bio = excluded.bio,
    -- Younger users' history stays private whatever is asked.
    public_history = case when minor then false else coalesce(p_public_history, profiles.public_history) end,
    is_minor = minor,
    notify_replies = coalesce(p_notify_replies, profiles.notify_replies),
    notify_followed = coalesce(p_notify_followed, profiles.notify_followed),
    -- A changed public profile is screened again before it is shown to others.
    moderation_status = case
      when profiles.display_name is distinct from excluded.display_name or profiles.bio is distinct from excluded.bio
        or profiles.avatar_url is distinct from excluded.avatar_url or profiles.username is distinct from excluded.username
      then 'pending'::public.content_status else profiles.moderation_status end
  returning * into result;
  return result;
end $$;

-- Marks the user's account deleted: the profile is anonymised at once, their posts stay as "[deleted]"
-- so threads still read, and the delete-account edge function removes the sign-in itself.
create or replace function public.delete_my_profile() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  update public.profiles set username = 'deleted_' || substr(replace(uid::text, '-', ''), 1, 12), display_name = null, avatar_url = null, bio = null,
    public_history = false, deleted_at = now() where id = uid;
  update public.discussions set author_id = null where author_id = uid;
  update public.replies set author_id = null where author_id = uid;
  delete from public.bookmarks where user_id = uid;
  delete from public.follows where user_id = uid;
  delete from public.notifications where user_id = uid;
  delete from public.blocks where blocker_id = uid or blocked_id = uid;
  delete from public.mutes where user_id = uid or muted_id = uid;
  perform public.audit('account.delete', 'profile', uid::text);
end $$;

create or replace function public.set_block(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if p_on then insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), p_user) on conflict do nothing;
  else delete from public.blocks where blocker_id = auth.uid() and blocked_id = p_user; end if;
end $$;

create or replace function public.set_mute(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if p_on then insert into public.mutes (user_id, muted_id) values (auth.uid(), p_user) on conflict do nothing;
  else delete from public.mutes where user_id = auth.uid() and muted_id = p_user; end if;
end $$;

-- ------------------------------------------------------------------ posting functions

create or replace function public.check_post_limits(uid uuid, kind text, p_body text) returns void
language plpgsql stable security definer set search_path = public as $$
declare
  lim jsonb := coalesce(public.setting('limits'), '{}');
  n integer;
begin
  if public.is_moderator(uid) then return; end if;
  if public.link_count(p_body) > coalesce((lim ->> 'max_links')::int, 5) then
    raise exception 'Too many links in one post.' using errcode = '22023';
  end if;
  if kind = 'discussion' then
    select count(*) into n from public.discussions where author_id = uid and created_at > now() - interval '1 day';
    if n >= coalesce((lim ->> 'discussions_per_day')::int, 5) then raise exception 'You have started the most discussions allowed today.' using errcode = '53400'; end if;
  else
    select count(*) into n from public.replies where author_id = uid and created_at > now() - interval '1 hour';
    if n >= coalesce((lim ->> 'replies_per_hour')::int, 30) then raise exception 'You have replied the most times allowed this hour.' using errcode = '53400'; end if;
    if exists (select 1 from public.replies where author_id = uid and created_at > now() - make_interval(secs => coalesce((lim ->> 'reply_gap_seconds')::int, 15))) then
      raise exception 'Please wait a few seconds between replies.' using errcode = '53400';
    end if;
  end if;
end $$;

create or replace function public.start_discussion(p_category text, p_title text, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id uuid;
begin
  perform public.assert_may_post(uid);
  p_title := public.clean_text(p_title); p_body := public.clean_text(p_body);
  perform public.check_post_limits(uid, 'discussion', p_body);
  insert into public.discussions (author_id, category, title, body) values (uid, p_category, p_title, p_body) returning id into new_id;
  insert into public.follows (user_id, discussion_id) values (uid, new_id) on conflict do nothing;
  return new_id;
end $$;

-- The one discussion for an article. Two people starting it at once both end up in the same
-- discussion: the unique article_key and ON CONFLICT make the insert happen once.
create or replace function public.start_article_discussion(p_article_key text, p_article jsonb, p_category text, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id uuid; headline text := left(public.clean_text(p_article ->> 'headline'), 160);
begin
  perform public.assert_may_post(uid);
  select id into new_id from public.discussions where article_key = p_article_key;
  if new_id is not null then return new_id; end if;
  p_body := public.clean_text(p_body);
  perform public.check_post_limits(uid, 'discussion', p_body);
  insert into public.discussions (author_id, category, title, body, article_key, article)
  values (uid, p_category, case when char_length(headline) >= 8 then headline else 'Discussion: ' || headline end, p_body, p_article_key,
          jsonb_build_object('headline', p_article ->> 'headline', 'kicker', p_article ->> 'kicker', 'image', p_article ->> 'image',
                             'published', p_article ->> 'published', 'url', p_article ->> 'url'))
  on conflict (article_key) do nothing
  returning id into new_id;
  if new_id is null then select id into new_id from public.discussions where article_key = p_article_key; end if;
  insert into public.follows (user_id, discussion_id) values (uid, new_id) on conflict do nothing;
  return new_id;
end $$;

create or replace function public.post_reply(p_discussion uuid, p_parent uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); d public.discussions; parent_depth smallint := -1; new_id uuid;
begin
  perform public.assert_may_post(uid);
  select * into d from public.discussions where id = p_discussion and deleted_at is null and status = 'approved';
  if d.id is null then raise exception 'That discussion is not open.' using errcode = 'P0002'; end if;
  if d.locked and not public.is_moderator(uid) then raise exception 'This discussion is locked.' using errcode = '42501'; end if;
  if d.slow_mode_seconds > 0 and not public.is_moderator(uid) and exists (
    select 1 from public.replies where discussion_id = d.id and author_id = uid and created_at > now() - make_interval(secs => d.slow_mode_seconds)
  ) then raise exception 'This discussion is in slow mode. Please wait before replying again.' using errcode = '53400'; end if;
  if d.author_id is not null and exists (select 1 from public.blocks where blocker_id = d.author_id and blocked_id = uid) then
    raise exception 'You cannot reply here.' using errcode = '42501';
  end if;
  if p_parent is not null then
    select depth into parent_depth from public.replies where id = p_parent and discussion_id = d.id and deleted_at is null;
    if parent_depth is null then raise exception 'That reply no longer exists.' using errcode = 'P0002'; end if;
  end if;
  p_body := public.clean_text(p_body);
  perform public.check_post_limits(uid, 'reply', p_body);
  insert into public.replies (discussion_id, parent_id, depth, author_id, body)
  values (d.id, p_parent, least(parent_depth + 1, 4), uid, p_body) returning id into new_id;
  insert into public.follows (user_id, discussion_id) values (uid, d.id) on conflict do nothing;
  return new_id;
end $$;

-- Editing sends the post back to moderation; deleting leaves "[deleted]" so the thread still reads.
create or replace function public.edit_post(p_type public.target_type, p_id uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if public.restricted(uid, array['ban', 'suspension']::public.restriction_kind[]) then raise exception 'Your account cannot edit at the moment.' using errcode = '42501'; end if;
  p_body := public.clean_text(p_body);
  if public.link_count(p_body) > coalesce((public.setting('limits') ->> 'max_links')::int, 5) then raise exception 'Too many links in one post.' using errcode = '22023'; end if;
  if p_type = 'discussion' then
    update public.discussions set title = coalesce(nullif(public.clean_text(p_title), ''), title), body = p_body, edited_at = now(), status = 'pending', status_reason = null
    where id = p_id and author_id = uid and deleted_at is null and not locked;
  elsif p_type = 'reply' then
    update public.replies set body = p_body, edited_at = now(), status = 'pending', status_reason = null
    where id = p_id and author_id = uid and deleted_at is null;
  end if;
  if not found then raise exception 'You can only edit your own posts.' using errcode = '42501'; end if;
end $$;

create or replace function public.delete_post(p_type public.target_type, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); is_mod boolean := public.is_moderator(uid);
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if p_type = 'discussion' then
    update public.discussions set deleted_at = now() where id = p_id and (author_id = uid or is_mod) and deleted_at is null;
  elsif p_type = 'reply' then
    update public.replies set deleted_at = now(), body = '[deleted]' where id = p_id and (author_id = uid or is_mod) and deleted_at is null;
  end if;
  if not found then raise exception 'You can only delete your own posts.' using errcode = '42501'; end if;
  if is_mod then perform public.audit('post.delete', p_type::text, p_id::text); end if;
end $$;

-- One upvote per person per post; calling again takes it back. No downvotes.
create or replace function public.toggle_vote(p_type public.target_type, p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); voted boolean;
begin
  if uid is null then raise exception 'Sign in to vote.' using errcode = '28000'; end if;
  if public.restricted(uid, array['ban', 'suspension']::public.restriction_kind[]) then raise exception 'Your account cannot vote at the moment.' using errcode = '42501'; end if;
  if p_type = 'discussion' and not exists (select 1 from public.discussions where id = p_id and status = 'approved' and deleted_at is null) then raise exception 'Not found.' using errcode = 'P0002'; end if;
  if p_type = 'reply' and not exists (select 1 from public.replies where id = p_id and status = 'approved' and deleted_at is null) then raise exception 'Not found.' using errcode = 'P0002'; end if;
  delete from public.votes where user_id = uid and target_type = p_type and target_id = p_id;
  voted := not found;
  if voted then insert into public.votes (user_id, target_type, target_id) values (uid, p_type, p_id); end if;
  if p_type = 'discussion' then update public.discussions set score = (select count(*) from public.votes where target_type = 'discussion' and target_id = p_id) where id = p_id;
  else update public.replies set score = (select count(*) from public.votes where target_type = 'reply' and target_id = p_id) where id = p_id; end if;
  return voted;
end $$;

create or replace function public.set_follow(p_discussion uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if p_on then insert into public.follows (user_id, discussion_id) values (auth.uid(), p_discussion) on conflict do nothing;
  else delete from public.follows where user_id = auth.uid() and discussion_id = p_discussion; end if;
end $$;

create or replace function public.set_bookmark(p_discussion uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if p_on then insert into public.bookmarks (user_id, discussion_id) values (auth.uid(), p_discussion) on conflict do nothing;
  else delete from public.bookmarks where user_id = auth.uid() and discussion_id = p_discussion; end if;
end $$;

create or replace function public.mark_notifications_read(p_ids bigint[] default null) returns void
language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

create or replace function public.report(p_type public.target_type, p_id uuid, p_reason text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'Sign in to report.' using errcode = '28000'; end if;
  select count(*) into n from public.reports where reporter_id = uid and created_at > now() - interval '1 day';
  if n >= coalesce((public.setting('limits') ->> 'reports_per_day')::int, 20) then raise exception 'You have sent the most reports allowed today.' using errcode = '53400'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason, note) values (uid, p_type, p_id, p_reason, nullif(public.clean_text(p_note), ''))
  on conflict (reporter_id, target_type, target_id) do nothing;
end $$;

create or replace function public.appeal(p_body text, p_type public.target_type default null, p_id uuid default null, p_restriction bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if p_restriction is not null and not exists (select 1 from public.account_restrictions where id = p_restriction and user_id = uid) then raise exception 'Not found.' using errcode = 'P0002'; end if;
  if p_type = 'discussion' and not exists (select 1 from public.discussions where id = p_id and author_id = uid) then raise exception 'Not found.' using errcode = 'P0002'; end if;
  if p_type = 'reply' and not exists (select 1 from public.replies where id = p_id and author_id = uid) then raise exception 'Not found.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.appeals where user_id = uid and status = 'open' and (target_id = p_id or restriction_id = p_restriction)) then raise exception 'You already have an open appeal for this.' using errcode = '23505'; end if;
  insert into public.appeals (user_id, target_type, target_id, restriction_id, body) values (uid, p_type, p_id, p_restriction, public.clean_text(p_body));
end $$;

-- ------------------------------------------------------------------ moderator functions

-- A person's decision on a post, overriding the AI's where they differ, always with written reasoning.
create or replace function public.moderate(p_type public.target_type, p_id uuid, p_decision text, p_reasoning text, p_category text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_status public.content_status;
begin
  if not public.is_moderator(uid) then raise exception 'Moderators only.' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reasoning)), 0) < 10 then raise exception 'Write a short reason for the decision.' using errcode = '22023'; end if;
  new_status := case p_decision when 'APPROVE' then 'approved' when 'BLOCK' then 'blocked' when 'REMOVE' then 'removed' else 'review' end::public.content_status;
  if p_type = 'discussion' then update public.discussions set status = new_status, status_reason = p_reasoning where id = p_id;
  elsif p_type = 'reply' then update public.replies set status = new_status, status_reason = p_reasoning where id = p_id;
  elsif p_type = 'profile' then update public.profiles set moderation_status = new_status where id = p_id; end if;
  insert into public.moderation_decisions (target_type, target_id, source, decision, category, moderator_id, reasoning)
  values (p_type, p_id, 'human', case when p_decision = 'REMOVE' then 'BLOCK' else p_decision end, p_category, uid, p_reasoning);
  update public.reports set status = case when p_decision = 'APPROVE' then 'dismissed' else 'actioned' end::public.report_status,
    resolved_by = uid, resolved_at = now(), resolution = p_reasoning where target_type = p_type and target_id = p_id and status = 'open';
  perform public.audit('moderate.' || lower(p_decision), p_type::text, p_id::text, jsonb_build_object('reasoning', p_reasoning, 'category', p_category));
end $$;

create or replace function public.set_discussion_controls(p_id uuid, p_pinned boolean default null, p_locked boolean default null, p_slow_mode_seconds integer default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  update public.discussions set pinned = coalesce(p_pinned, pinned), locked = coalesce(p_locked, locked), slow_mode_seconds = coalesce(p_slow_mode_seconds, slow_mode_seconds) where id = p_id;
  perform public.audit('discussion.controls', 'discussion', p_id::text, jsonb_build_object('pinned', p_pinned, 'locked', p_locked, 'slow_mode_seconds', p_slow_mode_seconds));
end $$;

create or replace function public.restrict_account(p_user uuid, p_kind public.restriction_kind, p_reason text, p_days integer default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id bigint;
begin
  if not public.is_moderator(uid) then raise exception 'Moderators only.' using errcode = '42501'; end if;
  if p_kind = 'ban' and not public.is_admin(uid) then raise exception 'Only administrators can ban.' using errcode = '42501'; end if;
  if public.is_moderator(p_user) and not public.is_admin(uid) then raise exception 'Only administrators can restrict moderators.' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 10 then raise exception 'Write a short reason.' using errcode = '22023'; end if;
  insert into public.account_restrictions (user_id, kind, reason, ends_at, created_by)
  values (p_user, p_kind, p_reason, case when p_days is null then null else now() + make_interval(days => p_days) end, uid) returning id into new_id;
  insert into public.notifications (user_id, kind, message) values (p_user, 'restriction', initcap(replace(p_kind::text, '_', ' ')) || ': ' || p_reason);
  perform public.audit('account.' || p_kind::text, 'profile', p_user::text, jsonb_build_object('reason', p_reason, 'days', p_days));
  return new_id;
end $$;

create or replace function public.lift_restriction(p_id bigint, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  update public.account_restrictions set lifted_at = now() where id = p_id and lifted_at is null;
  perform public.audit('restriction.lift', 'restriction', p_id::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.decide_appeal(p_id bigint, p_overturn boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.appeals;
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_note)), 0) < 10 then raise exception 'Write a short reason.' using errcode = '22023'; end if;
  update public.appeals set status = case when p_overturn then 'overturned' else 'upheld' end::public.appeal_status, decided_by = auth.uid(), decision_note = p_note, decided_at = now()
  where id = p_id and status = 'open' returning * into a;
  if a.id is null then raise exception 'That appeal is not open.' using errcode = 'P0002'; end if;
  if p_overturn then
    if a.restriction_id is not null then update public.account_restrictions set lifted_at = now() where id = a.restriction_id; end if;
    if a.target_type = 'discussion' then update public.discussions set status = 'approved', status_reason = p_note where id = a.target_id; end if;
    if a.target_type = 'reply' then update public.replies set status = 'approved', status_reason = p_note where id = a.target_id; end if;
  end if;
  insert into public.notifications (user_id, kind, message) values (a.user_id, 'appeal', case when p_overturn then 'Your appeal was accepted: ' else 'Your appeal was not accepted: ' end || p_note);
  perform public.audit('appeal.' || case when p_overturn then 'overturn' else 'uphold' end, 'appeal', p_id::text, jsonb_build_object('note', p_note));
end $$;

create or replace function public.set_role(p_user uuid, p_role public.user_role, p_is_beta boolean default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Administrators only.' using errcode = '42501'; end if;
  update public.profiles set role = p_role, is_beta = coalesce(p_is_beta, is_beta) where id = p_user;
  perform public.audit('account.role', 'profile', p_user::text, jsonb_build_object('role', p_role, 'is_beta', p_is_beta));
end $$;

create or replace function public.set_posting_mode(p_mode text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Administrators only.' using errcode = '42501'; end if;
  if p_mode not in ('off', 'beta', 'open') then raise exception 'Unknown mode.' using errcode = '22023'; end if;
  update public.app_settings set value = to_jsonb(p_mode), updated_at = now() where key = 'posting_mode';
  perform public.audit('settings.posting_mode', 'settings', 'posting_mode', jsonb_build_object('mode', p_mode));
end $$;

-- ------------------------------------------------------------------ triggers

-- Reply counts and activity count only approved, undeleted replies.
create or replace function public.refresh_discussion_counts() returns trigger
language plpgsql security definer set search_path = public as $$
declare did uuid := coalesce(new.discussion_id, old.discussion_id);
begin
  update public.discussions d set
    reply_count = (select count(*) from public.replies r where r.discussion_id = did and r.status = 'approved' and r.deleted_at is null),
    last_activity_at = greatest(d.created_at, coalesce((select max(created_at) from public.replies r where r.discussion_id = did and r.status = 'approved' and r.deleted_at is null), d.created_at))
  where d.id = did;
  return null;
end $$;
create trigger replies_counts after insert or update of status, deleted_at or delete on public.replies
  for each row execute function public.refresh_discussion_counts();

-- When a reply is approved: tell the person replied to and the discussion's followers,
-- respecting their settings, blocks and mutes.
create or replace function public.notify_on_approval() returns trigger
language plpgsql security definer set search_path = public as $$
declare parent_author uuid;
begin
  if new.status <> 'approved' or old.status = 'approved' or new.author_id is null then return new; end if;
  select author_id into parent_author from public.replies where id = new.parent_id;
  if parent_author is null then select author_id into parent_author from public.discussions where id = new.discussion_id; end if;
  insert into public.notifications (user_id, kind, discussion_id, reply_id, actor_id)
  select p.id, 'reply', new.discussion_id, new.id, new.author_id from public.profiles p
  where p.id = parent_author and p.id <> new.author_id and p.notify_replies and p.deleted_at is null
    and not exists (select 1 from public.blocks b where b.blocker_id = p.id and b.blocked_id = new.author_id)
    and not exists (select 1 from public.mutes m where m.user_id = p.id and m.muted_id = new.author_id);
  insert into public.notifications (user_id, kind, discussion_id, reply_id, actor_id)
  select f.user_id, 'followed_activity', new.discussion_id, new.id, new.author_id from public.follows f join public.profiles p on p.id = f.user_id
  where f.discussion_id = new.discussion_id and f.user_id <> new.author_id and f.user_id is distinct from parent_author
    and p.notify_followed and p.deleted_at is null
    and not exists (select 1 from public.blocks b where b.blocker_id = f.user_id and b.blocked_id = new.author_id)
    and not exists (select 1 from public.mutes m where m.user_id = f.user_id and m.muted_id = new.author_id);
  return new;
end $$;
create trigger replies_notify after update of status on public.replies
  for each row execute function public.notify_on_approval();

-- Content the author can see while it waits gets a notification when it is held or blocked.
create or replace function public.notify_on_restriction() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('blocked', 'removed') and old.status is distinct from new.status and new.author_id is not null then
    insert into public.notifications (user_id, kind, discussion_id, message)
    values (new.author_id, 'moderation', case when tg_table_name = 'discussions' then new.id else null end,
            'Your post was not published: ' || coalesce(new.status_reason, 'it breaks the community guidelines') || '. You can appeal from your account page.');
  end if;
  return new;
end $$;
create trigger discussions_restricted after update of status on public.discussions for each row execute function public.notify_on_restriction();
create trigger replies_restricted after update of status on public.replies for each row execute function public.notify_on_restriction();

-- ------------------------------------------------------------------ reading

-- Whether the signed-in user can see a post: approved and not deleted, or their own, or they moderate.
create or replace function public.visible(p_status public.content_status, p_author uuid, p_deleted timestamptz) returns boolean
language sql stable as $$
  select (p_status = 'approved' and p_deleted is null) or (p_author is not null and p_author = auth.uid()) or public.is_moderator()
$$;

-- Public profile fields only. Email and role-sensitive settings are not here.
create or replace view public.public_profiles with (security_invoker = false) as
  select id, username, case when moderation_status = 'approved' then display_name end as display_name,
         case when moderation_status = 'approved' then avatar_url end as avatar_url,
         case when moderation_status = 'approved' then bio end as bio,
         role in ('moderator', 'admin') as is_moderator, public_history, created_at
  from public.profiles where deleted_at is null;

-- The discussions list, with trending and "most discussed" measures from real activity only.
create or replace view public.discussion_list with (security_invoker = true) as
  select d.id, d.category, d.title, left(d.body, 280) as excerpt, d.article_key, d.article, d.status, d.pinned, d.locked,
         d.reply_count, d.score, d.last_activity_at, d.created_at, d.author_id, d.search,
         (select count(*) from public.replies r where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.created_at > now() - interval '2 days') as replies_48h,
         (select count(*) from public.replies r where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.created_at > now() - interval '7 days') as replies_7d
  from public.discussions d where d.deleted_at is null;

-- ------------------------------------------------------------------ row-level security

alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.blocks enable row level security;
alter table public.mutes enable row level security;
alter table public.categories enable row level security;
alter table public.discussions enable row level security;
alter table public.replies enable row level security;
alter table public.votes enable row level security;
alter table public.follows enable row level security;
alter table public.bookmarks enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_decisions enable row level security;
alter table public.account_restrictions enable row level security;
alter table public.appeals enable row level security;
alter table public.audit_log enable row level security;

-- Reads. There are no insert, update or delete policies: writes go through the functions above.
create policy "posting mode is public" on public.app_settings for select using (key = 'posting_mode' or public.is_moderator());
create policy "own profile" on public.profiles for select using (id = auth.uid() or public.is_moderator());
create policy "own blocks" on public.blocks for select using (blocker_id = auth.uid());
create policy "own mutes" on public.mutes for select using (user_id = auth.uid());
create policy "categories are public" on public.categories for select using (true);
create policy "visible discussions" on public.discussions for select using (public.visible(status, author_id, deleted_at));
create policy "visible replies" on public.replies for select using (
  (public.visible(status, author_id, null) or (deleted_at is not null and exists (select 1 from public.discussions d where d.id = discussion_id and d.status = 'approved')))
);
create policy "own votes" on public.votes for select using (user_id = auth.uid());
create policy "own follows" on public.follows for select using (user_id = auth.uid());
create policy "own bookmarks" on public.bookmarks for select using (user_id = auth.uid());
create policy "own notifications" on public.notifications for select using (user_id = auth.uid());
create policy "own reports" on public.reports for select using (reporter_id = auth.uid() or public.is_moderator());
create policy "decisions for moderators and authors" on public.moderation_decisions for select using (
  public.is_moderator()
  or (target_type = 'discussion' and exists (select 1 from public.discussions d where d.id = target_id and d.author_id = auth.uid()))
  or (target_type = 'reply' and exists (select 1 from public.replies r where r.id = target_id and r.author_id = auth.uid()))
);
create policy "own restrictions" on public.account_restrictions for select using (user_id = auth.uid() or public.is_moderator());
create policy "own appeals" on public.appeals for select using (user_id = auth.uid() or public.is_moderator());
create policy "audit for administrators" on public.audit_log for select using (public.is_admin());

-- Only the functions above may change data; nobody signed in writes tables directly.
revoke insert, update, delete on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant select on public.public_profiles, public.discussion_list to anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.save_profile, public.delete_my_profile, public.set_block, public.set_mute,
  public.start_discussion, public.start_article_discussion, public.post_reply, public.edit_post, public.delete_post,
  public.toggle_vote, public.set_follow, public.set_bookmark, public.mark_notifications_read, public.report, public.appeal,
  public.moderate, public.set_discussion_controls, public.restrict_account, public.lift_restriction, public.decide_appeal,
  public.set_role, public.set_posting_mode, public.is_moderator, public.is_admin, public.visible, public.setting
to authenticated;
grant execute on function public.visible, public.is_moderator, public.setting to anon;
