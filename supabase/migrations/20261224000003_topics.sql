-- Topics: what members talk about, inside the nine fixed subjects.
-- Members create them by starting a discussion under a new name; nobody has to
-- approve one first. The name is screened together with that first post, and a
-- topic is public only while it has at least one public discussion, so a topic
-- made for a post that is blocked never appears. The same name can exist once:
-- names are compared without case, punctuation or a leading "the", and near
-- matches are suggested while someone types.

-- What two spellings of one name share. Punctuation is listed rather than "anything
-- that isn't a letter", because Gurmukhi and Shahmukhi vowel signs aren't letters to Postgres.
create or replace function public.topic_key(t text) returns text
language sql immutable as $$
  select nullif(regexp_replace(btrim(regexp_replace(
    regexp_replace(lower(public.clean_text(t)), '[''’‘`]', '', 'g'),
    '[[:space:][:punct:]“”।॥،۔–—]+', ' ', 'g')), '^the ', ''), '')
$$;

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  key text not null unique,
  category text not null references public.categories (slug),
  status public.content_status not null default 'pending',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index topics_category on public.topics (category);
create index topics_creator on public.topics (created_by, created_at desc);

-- Other names that lead to a topic, kept when topics are merged or renamed.
create table public.topic_aliases (
  key text primary key,
  topic_id uuid not null references public.topics (id) on delete cascade
);

create table public.topic_follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, topic_id)
);

alter table public.discussions add column topic_id uuid references public.topics (id) on delete set null;
create index discussions_topic on public.discussions (topic_id, last_activity_at desc) where deleted_at is null;

-- The topic with this name, made if it doesn't exist. Two people naming the same new topic at once get one topic.
-- Internal: called by the posting functions only.
create or replace function public.resolve_topic(uid uuid, p_name text, p_category text) returns uuid
language plpgsql security definer set search_path = public as $$
declare k text; tid uuid; st public.content_status;
begin
  p_name := btrim(regexp_replace(public.clean_text(p_name), '\s+', ' ', 'g'));
  if p_name = '' then return null; end if;
  k := public.topic_key(p_name);
  if k is null or char_length(p_name) not between 2 and 40 then raise exception 'A topic name is 2 to 40 characters.' using errcode = '22023'; end if;
  if public.link_count(p_name) > 0 then raise exception 'A topic name cannot be a link.' using errcode = '22023'; end if;
  select t.id, t.status into tid, st from public.topics t where t.key = k or t.id = (select a.topic_id from public.topic_aliases a where a.key = k);
  if tid is null then
    if not public.is_moderator(uid) and (select count(*) from public.topics where created_by = uid and created_at > now() - interval '1 day')
        >= coalesce((public.setting('limits') ->> 'topics_per_day')::int, 3) then
      raise exception 'You have created the most new topics allowed today. You can still post under an existing one.' using errcode = '53400';
    end if;
    insert into public.topics (name, key, category, created_by) values (p_name, k, p_category, uid) on conflict (key) do nothing returning id into tid;
    if tid is null then select id into tid from public.topics where key = k; end if;
  elsif st in ('blocked', 'removed') then
    raise exception 'That topic is not available.' using errcode = '42501';
  end if;
  return tid;
end $$;

-- The posting functions gain a topic. A discussion always sits in its topic's subject.
drop function public.start_discussion(text, text, text);
create function public.start_discussion(p_category text, p_title text, p_body text, p_topic text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id uuid; tid uuid;
begin
  perform public.assert_may_post(uid);
  p_title := public.clean_text(p_title); p_body := public.clean_text(p_body);
  perform public.check_post_limits(uid, 'discussion', p_body);
  tid := public.resolve_topic(uid, p_topic, p_category);
  insert into public.discussions (author_id, category, title, body, topic_id)
  values (uid, coalesce((select category from public.topics where id = tid), p_category), p_title, p_body, tid) returning id into new_id;
  insert into public.follows (user_id, discussion_id) values (uid, new_id) on conflict do nothing;
  return new_id;
end $$;

drop function public.start_article_discussion(text, jsonb, text, text);
create function public.start_article_discussion(p_article_key text, p_article jsonb, p_category text, p_body text, p_topic text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_id uuid; tid uuid; headline text := left(public.clean_text(p_article ->> 'headline'), 160);
begin
  perform public.assert_may_post(uid);
  select id into new_id from public.discussions where article_key = p_article_key;
  if new_id is not null then return new_id; end if;
  p_body := public.clean_text(p_body);
  perform public.check_post_limits(uid, 'discussion', p_body);
  tid := public.resolve_topic(uid, p_topic, p_category);
  insert into public.discussions (author_id, category, title, body, article_key, article, topic_id)
  values (uid, coalesce((select category from public.topics where id = tid), p_category),
          case when char_length(headline) >= 8 then headline else 'Discussion: ' || headline end, p_body, p_article_key,
          jsonb_build_object('headline', p_article ->> 'headline', 'kicker', p_article ->> 'kicker', 'image', p_article ->> 'image',
                             'published', p_article ->> 'published', 'url', p_article ->> 'url'), tid)
  on conflict (article_key) do nothing
  returning id into new_id;
  if new_id is null then select id into new_id from public.discussions where article_key = p_article_key; end if;
  insert into public.follows (user_id, discussion_id) values (uid, new_id) on conflict do nothing;
  return new_id;
end $$;

-- A new topic becomes public with its first approved discussion: that check read its name too.
create or replace function public.approve_topic_with_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and new.topic_id is not null then
    update public.topics set status = 'approved' where id = new.topic_id and status = 'pending';
  end if;
  return new;
end $$;
create trigger discussions_topic_approval after update of status on public.discussions for each row execute function public.approve_topic_with_post();

-- A deleted account leaves nothing pointing back to it.
create or replace function public.forget_topic_creator() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.topics set created_by = null where created_by = new.id;
    delete from public.topic_follows where user_id = new.id;
  end if;
  return new;
end $$;
create trigger profiles_forget_topics after update of deleted_at on public.profiles for each row execute function public.forget_topic_creator();

create or replace function public.set_topic_follow(p_topic uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if p_on then insert into public.topic_follows (user_id, topic_id) values (auth.uid(), p_topic) on conflict do nothing;
  else delete from public.topic_follows where user_id = auth.uid() and topic_id = p_topic; end if;
end $$;

-- Moderators can rename a topic, move it to another subject, merge a duplicate into it, or take it down.
create or replace function public.edit_topic(p_id uuid, p_reason text, p_name text default null, p_category text default null, p_merge_into uuid default null, p_remove boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare t public.topics; k text;
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 10 then raise exception 'Write a short reason for the decision.' using errcode = '22023'; end if;
  select * into t from public.topics where id = p_id;
  if t.id is null then raise exception 'Not found.' using errcode = 'P0002'; end if;
  if p_merge_into is not null then
    if p_merge_into = p_id or not exists (select 1 from public.topics where id = p_merge_into and status = 'approved') then raise exception 'Pick another topic to merge into.' using errcode = '22023'; end if;
    update public.discussions set topic_id = p_merge_into, category = (select category from public.topics where id = p_merge_into) where topic_id = p_id;
    insert into public.topic_follows (user_id, topic_id) select user_id, p_merge_into from public.topic_follows where topic_id = p_id on conflict do nothing;
    update public.topic_aliases set topic_id = p_merge_into where topic_id = p_id;
    delete from public.topics where id = p_id;
    insert into public.topic_aliases (key, topic_id) values (t.key, p_merge_into) on conflict (key) do update set topic_id = excluded.topic_id;
  elsif p_remove then
    update public.topics set status = 'removed' where id = p_id;
    update public.discussions set topic_id = null where topic_id = p_id;
  else
    if p_name is not null then
      p_name := btrim(regexp_replace(public.clean_text(p_name), '\s+', ' ', 'g'));
      k := public.topic_key(p_name);
      if k is null or char_length(p_name) not between 2 and 40 then raise exception 'A topic name is 2 to 40 characters.' using errcode = '22023'; end if;
      if exists (select 1 from public.topics where key = k and id <> p_id) then raise exception 'Another topic has that name: merge them instead.' using errcode = '22023'; end if;
      delete from public.topic_aliases where key = k and topic_id = p_id;
      update public.topics set name = p_name, key = k where id = p_id;
      if k <> t.key then insert into public.topic_aliases (key, topic_id) values (t.key, p_id) on conflict (key) do nothing; end if;
    end if;
    if p_category is not null then
      update public.topics set category = p_category where id = p_id;
      update public.discussions set category = p_category where topic_id = p_id;
    end if;
  end if;
  perform public.audit('topic.edit', 'topic', p_id::text, jsonb_build_object('was', t.name, 'name', p_name, 'category', p_category, 'merged_into', p_merge_into, 'removed', p_remove, 'reasoning', p_reason));
end $$;

-- ------------------------------------------------------------------ reading

-- The list gains the discussion's topic, and what trending is judged by: how many different people
-- replied in the last two days, each counted once and for less as the hours pass. An old, long
-- discussion doesn't stay on top, and two people going back and forth can't push one up.
create or replace view public.discussion_list with (security_invoker = true) as
  select d.id, d.category, d.title, left(d.body, 280) as excerpt, d.article_key, d.article, d.status, d.pinned, d.locked,
         d.reply_count, d.score, d.last_activity_at, d.created_at, d.author_id, d.search,
         (select count(*) from public.replies r where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.created_at > now() - interval '2 days') as replies_48h,
         (select count(*) from public.replies r where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.created_at > now() - interval '7 days') as replies_7d,
         d.topic_id, t.name as topic_name, tr.people as people_48h, tr.trend
  from public.discussions d
  left join public.topics t on t.id = d.topic_id
  cross join lateral (
    select count(*) as people, coalesce(sum(power(0.5, extract(epoch from now() - x.latest) / 43200.0)), 0)::double precision as trend
    from (select max(r.created_at) as latest from public.replies r
          where r.discussion_id = d.id and r.status = 'approved' and r.deleted_at is null and r.author_id is not null and r.created_at > now() - interval '2 days'
          group by r.author_id) x
  ) tr
  where d.deleted_at is null;

-- Topics with at least one public discussion, and real counts.
create view public.topic_list with (security_invoker = true) as
  select t.id, t.name, t.key, t.category, t.created_at, c.discussion_count, c.active_7d, c.last_activity_at
  from public.topics t
  cross join lateral (
    select count(*) as discussion_count, count(*) filter (where d.last_activity_at > now() - interval '7 days') as active_7d, max(d.last_activity_at) as last_activity_at
    from public.discussions d where d.topic_id = t.id and d.status = 'approved' and d.deleted_at is null
  ) c
  where t.status = 'approved' and c.discussion_count > 0;

-- Existing topics close to what someone is typing, so "Nijjar" and "Hardeep Nijjar" lead to the same place.
create or replace function public.similar_topics(p_name text) returns table (id uuid, name text, category text, discussion_count bigint)
language sql stable set search_path = public as $$
  with q as (select public.topic_key(p_name) as k),
  w as (select array(select x from q, unnest(string_to_array(q.k, ' ')) x where char_length(x) > 2 and x not in ('and', 'for', 'the', 'case', 'sikh', 'sikhs', 'punjab', 'news')) as words)
  select l.id, l.name, l.category, l.discussion_count
  from public.topic_list l, q, w
  where q.k is not null and (
    l.key like replace(replace(replace(q.k, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    or string_to_array(l.key, ' ') && w.words
    or l.id = (select a.topic_id from public.topic_aliases a where a.key = q.k))
  order by (l.key = q.k) desc, l.discussion_count desc, l.name
  limit 6
$$;

-- The moderation queue shows a post's topic with its title, since the name is judged too.
create or replace function public.moderation_queue(p_limit integer default 50, p_offset integer default 0)
returns table (target_type public.target_type, target_id uuid, status public.content_status, title text, body text, author_id uuid, created_at timestamptz,
               ai_decision text, ai_category text, ai_confidence numeric, ai_explanation text, open_reports bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  return query
  with items as (
    select 'discussion'::public.target_type as t, d.id, d.status, d.title || coalesce(' (topic: ' || tp.name || ')', '') as title, d.body, d.author_id, d.created_at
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

alter table public.topics enable row level security;
alter table public.topic_aliases enable row level security;
alter table public.topic_follows enable row level security;
create policy "visible topics" on public.topics for select using (status = 'approved' or created_by = auth.uid() or public.is_moderator());
create policy "names of visible topics" on public.topic_aliases for select using (exists (select 1 from public.topics t where t.id = topic_id));
create policy "own topic follows" on public.topic_follows for select using (user_id = auth.uid());

revoke all on public.topics, public.topic_aliases, public.topic_follows, public.topic_list, public.discussion_list from anon, authenticated;
-- Who created a topic isn't shown.
grant select (id, name, key, category, status, created_at) on public.topics to anon, authenticated;
grant select on public.topic_aliases, public.topic_follows, public.topic_list, public.discussion_list to anon, authenticated;

revoke execute on function public.topic_key, public.resolve_topic, public.start_discussion, public.start_article_discussion, public.approve_topic_with_post,
  public.forget_topic_creator, public.set_topic_follow, public.edit_topic, public.similar_topics, public.moderation_queue from public, anon, authenticated;
grant execute on function public.start_discussion, public.start_article_discussion, public.set_topic_follow, public.edit_topic, public.moderation_queue to authenticated;
grant execute on function public.similar_topics, public.topic_key, public.clean_text to anon, authenticated;
