-- What the community pages need: members and a short description for each topic,
-- "3 new" since someone last looked, the best reply shown with a post, polls,
-- and a home feed that leans toward the topics someone joined.
-- Who joined what, and who voted for what, is never shown to anyone else.

alter table public.topics add column about text check (char_length(about) <= 240), add column rules text check (char_length(rules) <= 600);
grant select (about, rules) on public.topics to anon, authenticated;
alter table public.topic_follows add column seen_at timestamptz not null default now();

-- ------------------------------------------------------------------ polls

-- A discussion can carry one poll. Its options are fixed once posted, and are screened with the post.
create table public.polls (
  discussion_id uuid primary key references public.discussions (id) on delete cascade,
  options text[] not null check (cardinality(options) between 2 and 5),
  closes_at timestamptz not null
);
create table public.poll_votes (
  discussion_id uuid not null references public.polls (discussion_id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  choice integer not null check (choice between 1 and 5),
  primary key (discussion_id, user_id)
);
create index poll_votes_user on public.poll_votes (user_id);

drop function public.start_discussion(text, text, text, text);
create function public.start_discussion(p_category text, p_title text, p_body text, p_topic text default null, p_poll jsonb default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id uuid; tid uuid; opts text[];
begin
  perform public.assert_may_post(uid);
  p_title := public.clean_text(p_title); p_body := public.clean_text(p_body);
  perform public.check_post_limits(uid, 'discussion', p_body);
  if p_poll is not null and p_poll <> 'null'::jsonb then
    if jsonb_typeof(p_poll) <> 'array' then raise exception 'A poll is a list of options.' using errcode = '22023'; end if;
    select array_agg(btrim(regexp_replace(public.clean_text(o), '\s+', ' ', 'g')) order by n) into opts from jsonb_array_elements_text(p_poll) with ordinality x(o, n);
    if coalesce(cardinality(opts), 0) not between 2 and 5 then raise exception 'A poll has 2 to 5 options.' using errcode = '22023'; end if;
    if exists (select 1 from unnest(opts) o where char_length(o) not between 1 and 80 or public.link_count(o) > 0) then raise exception 'A poll option is 1 to 80 characters, without links.' using errcode = '22023'; end if;
    if (select count(distinct lower(o)) from unnest(opts) o) < cardinality(opts) then raise exception 'Two poll options are the same.' using errcode = '22023'; end if;
  end if;
  tid := public.resolve_topic(uid, p_topic, p_category);
  insert into public.discussions (author_id, category, title, body, topic_id)
  values (uid, coalesce((select category from public.topics where id = tid), p_category), p_title, p_body, tid) returning id into new_id;
  if opts is not null then insert into public.polls (discussion_id, options, closes_at) values (new_id, opts, now() + interval '3 days'); end if;
  insert into public.follows (user_id, discussion_id) values (uid, new_id) on conflict do nothing;
  return new_id;
end $$;

-- One vote each, changeable until the poll closes.
create function public.vote_poll(p_discussion uuid, p_choice integer) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.polls;
begin
  if uid is null then raise exception 'Sign in to vote.' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid and deleted_at is null) then raise exception 'Create a profile first.' using errcode = '28000'; end if;
  if not exists (select 1 from auth.users u where u.id = uid and u.email_confirmed_at is not null) then raise exception 'Verify your email address before voting.' using errcode = '28000'; end if;
  if public.restricted(uid, array['ban', 'suspension']::public.restriction_kind[]) then raise exception 'Your account cannot vote at the moment.' using errcode = '42501'; end if;
  select x.* into p from public.polls x join public.discussions d on d.id = x.discussion_id where x.discussion_id = p_discussion and d.status = 'approved' and d.deleted_at is null and not d.locked;
  if p.discussion_id is null then raise exception 'Not found.' using errcode = 'P0002'; end if;
  if p.closes_at <= now() then raise exception 'This poll has closed.' using errcode = '22023'; end if;
  if p_choice is null or p_choice not between 1 and cardinality(p.options) then raise exception 'Pick one of the options.' using errcode = '22023'; end if;
  insert into public.poll_votes (discussion_id, user_id, choice) values (p_discussion, uid, p_choice)
  on conflict (discussion_id, user_id) do update set choice = excluded.choice;
end $$;

-- The poll as this reader may see it: the split only after they vote or once it closes, so nobody is led by it.
create function public.poll_of(p_discussion uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('options', to_jsonb(p.options), 'closes_at', p.closes_at, 'mine', m.choice,
    'votes', (select count(*) from public.poll_votes v where v.discussion_id = p.discussion_id),
    'counts', case when m.choice is not null or p.closes_at <= now() then
      (select jsonb_agg((select count(*) from public.poll_votes v where v.discussion_id = p.discussion_id and v.choice = n) order by n) from generate_series(1, cardinality(p.options)) n) end)
  from public.polls p join public.discussions d on d.id = p.discussion_id
  left join public.poll_votes m on m.discussion_id = p.discussion_id and m.user_id = auth.uid()
  where p.discussion_id = p_discussion and public.visible(d.status, d.author_id, d.deleted_at)
$$;

-- ------------------------------------------------------------------ topics

create function public.topic_members(p_topic uuid) returns bigint
language sql stable security definer set search_path = public as $$ select count(*) from public.topic_follows where topic_id = p_topic $$;

-- The topics someone joined, with how many discussions others started there since they last looked.
create function public.my_topics() returns table (id uuid, name text, category text, fresh bigint)
language sql stable security definer set search_path = public as $$
  select t.id, t.name, t.category,
    (select count(*) from public.discussions d where d.topic_id = t.id and d.status = 'approved' and d.deleted_at is null and d.created_at > f.seen_at and d.author_id is distinct from f.user_id)
  from public.topic_follows f join public.topics t on t.id = f.topic_id
  where f.user_id = auth.uid() and t.status = 'approved'
  order by 4 desc, t.name
$$;

create function public.mark_topic_seen(p_topic uuid) returns void
language sql security definer set search_path = public as $$ update public.topic_follows set seen_at = now() where user_id = auth.uid() and topic_id = p_topic $$;

-- Moderators write a topic's description and rules.
create function public.describe_topic(p_id uuid, p_about text, p_rules text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  p_about := nullif(public.clean_text(p_about), ''); p_rules := nullif(public.clean_text(p_rules), '');
  if char_length(p_about) > 240 or char_length(p_rules) > 600 then raise exception 'Keep the description under 240 characters and the rules under 600.' using errcode = '22023'; end if;
  update public.topics set about = p_about, rules = p_rules where id = p_id;
  if not found then raise exception 'Not found.' using errcode = 'P0002'; end if;
  perform public.audit('topic.describe', 'topic', p_id::text, jsonb_build_object('about', p_about, 'rules', p_rules));
end $$;

-- A deleted account's poll votes go with it.
create or replace function public.forget_topic_creator() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.topics set created_by = null where created_by = new.id;
    delete from public.topic_follows where user_id = new.id;
    delete from public.poll_votes where user_id = new.id;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------------ reading

-- Someone this reader has muted or blocked.
create function public.hidden_from_me(p_author uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and p_author is not null and (
    exists (select 1 from public.mutes where user_id = auth.uid() and muted_id = p_author)
    or exists (select 1 from public.blocks where blocker_id = auth.uid() and blocked_id = p_author))
$$;

-- The list leaves out people the reader muted, and gains the poll, the best reply (one that people upvoted),
-- and the home feed's order: activity by different people, a lift for joined topics, and newer posts first.
create or replace view public.discussion_list with (security_invoker = true) as
  select d.id, d.category, d.title, left(d.body, 280) as excerpt, d.article_key, d.article, d.status, d.pinned, d.locked,
         d.reply_count, d.score, d.last_activity_at, d.created_at, d.author_id, d.search,
         (select count(*) from public.replies r where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.created_at > now() - interval '2 days') as replies_48h,
         (select count(*) from public.replies r where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.created_at > now() - interval '7 days') as replies_7d,
         d.topic_id, t.name as topic_name, tr.people as people_48h, tr.trend,
         (select jsonb_build_object('id', r.id, 'author_id', r.author_id, 'body', left(r.body, 240), 'score', r.score)
          from public.replies r where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.score > 0 and not public.hidden_from_me(r.author_id)
          order by r.score desc, r.created_at limit 1) as top_reply,
         public.poll_of(d.id) as poll,
         (1 + tr.trend + case when d.topic_id is not null and exists (select 1 from public.topic_follows f where f.topic_id = d.topic_id and f.user_id = auth.uid()) then 3 else 0 end)
           * power(0.5, extract(epoch from now() - d.last_activity_at) / 172800.0)::double precision as for_you
  from public.discussions d
  left join public.topics t on t.id = d.topic_id
  cross join lateral (
    select count(*) as people, coalesce(sum(power(0.5, extract(epoch from now() - x.latest) / 43200.0)), 0)::double precision as trend
    from (select max(r.created_at) as latest from public.replies r
          where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.author_id is not null and r.created_at > now() - interval '2 days'
          group by r.author_id) x
  ) tr
  where d.deleted_at is null and not public.hidden_from_me(d.author_id);

create or replace view public.topic_list with (security_invoker = true) as
  select t.id, t.name, t.key, t.category, t.created_at, c.discussion_count, c.active_7d, c.last_activity_at,
         public.topic_members(t.id) as member_count, t.about, t.rules
  from public.topics t
  cross join lateral (
    select count(*) as discussion_count, count(*) filter (where d.last_activity_at > now() - interval '7 days') as active_7d, max(d.last_activity_at) as last_activity_at
    from public.discussions d where d.topic_id = t.id and d.status = 'approved' and d.deleted_at is null
  ) c
  where t.status = 'approved' and c.discussion_count > 0;

-- Moderators see a post's poll options with its text.
create function public.with_poll(p_body text, p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select p_body || coalesce((select E'\n\nPoll: ' || array_to_string(options, ' / ') from public.polls where discussion_id = p_id), '')
$$;
create or replace function public.moderation_queue(p_limit integer default 50, p_offset integer default 0)
returns table (target_type public.target_type, target_id uuid, status public.content_status, title text, body text, author_id uuid, created_at timestamptz,
               ai_decision text, ai_category text, ai_confidence numeric, ai_explanation text, open_reports bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  return query
  with items as (
    select 'discussion'::public.target_type as t, d.id, d.status, d.title || coalesce(' (topic: ' || tp.name || ')', '') as title, public.with_poll(d.body, d.id) as body, d.author_id, d.created_at
      from public.discussions d left join public.topics tp on tp.id = d.topic_id
      where d.deleted_at is null and (d.status in ('pending', 'review') or exists (select 1 from public.reports r where r.target_type = 'discussion' and r.target_id = d.id and r.status = 'open'))
    union all
    select 'reply', r.id, r.status, null, r.body, r.author_id, r.created_at from public.replies r
      where r.deleted_at is null and (r.status in ('pending', 'review') or exists (select 1 from public.reports x where x.target_type = 'reply' and x.target_id = r.id and x.status = 'open'))
    union all
    select 'profile', p.id, p.moderation_status, coalesce(p.display_name, p.username), coalesce(p.bio, ''), p.id, p.created_at from public.profiles p
      where p.deleted_at is null and (p.moderation_status in ('pending', 'review') or exists (select 1 from public.reports x where x.target_type = 'profile' and x.target_id = p.id and x.status = 'open'))
  )
  select i.t, i.id, i.status, i.title, i.body, i.author_id, i.created_at, m.decision, m.category, m.confidence, m.explanation,
         (select count(*) from public.reports r where r.target_type = i.t and r.target_id = i.id and r.status = 'open')
  from items i
  left join lateral (select decision, category, confidence, explanation from public.moderation_decisions md where md.target_type = i.t and md.target_id = i.id order by md.created_at desc limit 1) m on true
  order by (i.status = 'review') desc, i.created_at desc
  limit least(p_limit, 200) offset p_offset;
end $$;

-- ------------------------------------------------------------------ who may do what

-- Polls are read through poll_of only, and nobody but the voter can learn how they voted.
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;
revoke all on public.polls, public.poll_votes from anon, authenticated;
revoke execute on function public.start_discussion, public.vote_poll, public.poll_of, public.topic_members, public.my_topics, public.mark_topic_seen,
  public.describe_topic, public.hidden_from_me, public.with_poll from public, anon, authenticated;
grant execute on function public.start_discussion, public.vote_poll, public.my_topics, public.mark_topic_seen, public.describe_topic to authenticated;
grant execute on function public.poll_of, public.topic_members, public.hidden_from_me to anon, authenticated;
