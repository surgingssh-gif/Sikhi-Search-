-- Moderation tools: the queue, flagged accounts and one-call moderator views.
-- All moderator-only; each checks the caller's role on the server.

-- Everything waiting on a person, newest first, with the latest automatic decision and open reports.
create or replace function public.moderation_queue(p_limit integer default 50, p_offset integer default 0)
returns table (target_type public.target_type, target_id uuid, status public.content_status, title text, body text, author_id uuid, created_at timestamptz,
               ai_decision text, ai_category text, ai_confidence numeric, ai_explanation text, open_reports bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  return query
  with items as (
    select 'discussion'::public.target_type as t, d.id, d.status, d.title, d.body, d.author_id, d.created_at from public.discussions d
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

-- Accounts whose recent conduct needs a person's eye: blocked posts, many reports from many people,
-- bursts of posting, the same text posted again and again. Never by viewpoint.
create or replace function public.flagged_accounts()
returns table (user_id uuid, username text, blocked_7d bigint, reviewed_7d bigint, reports_7d bigint, reporters_7d bigint, posts_1h bigint, duplicates_24h bigint, active_restriction text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  return query
  with posts as (
    select author_id as uid, status, created_at, body from public.discussions where author_id is not null and created_at > now() - interval '7 days'
    union all
    select author_id, status, created_at, body from public.replies where author_id is not null and created_at > now() - interval '7 days'
  ),
  rep as (
    select coalesce(d.author_id, r2.author_id, case when x.target_type = 'profile' then x.target_id end) as uid, x.reporter_id
    from public.reports x
    left join public.discussions d on x.target_type = 'discussion' and d.id = x.target_id
    left join public.replies r2 on x.target_type = 'reply' and r2.id = x.target_id
    where x.created_at > now() - interval '7 days'
  ),
  stats as (
    select p.id as uid, p.username,
      (select count(*) from posts where posts.uid = p.id and posts.status in ('blocked', 'removed')) as blocked_7d,
      (select count(*) from posts where posts.uid = p.id and posts.status = 'review') as reviewed_7d,
      (select count(*) from rep where rep.uid = p.id) as reports_7d,
      (select count(distinct reporter_id) from rep where rep.uid = p.id) as reporters_7d,
      (select count(*) from posts where posts.uid = p.id and posts.created_at > now() - interval '1 hour') as posts_1h,
      (select coalesce(max(n), 0) from (select count(*) as n from posts where posts.uid = p.id and posts.created_at > now() - interval '1 day' group by md5(posts.body)) g) as duplicates_24h,
      (select string_agg(kind::text, ', ') from public.account_restrictions ar where ar.user_id = p.id and ar.lifted_at is null and (ar.ends_at is null or ar.ends_at > now()) and ar.kind <> 'warning') as active_restriction
    from public.profiles p where p.deleted_at is null
  )
  select s.uid, s.username, s.blocked_7d, s.reviewed_7d, s.reports_7d, s.reporters_7d, s.posts_1h, s.duplicates_24h, s.active_restriction from stats s
  where s.blocked_7d >= 3 or (s.reports_7d >= 5 and s.reporters_7d >= 3) or s.posts_1h >= 20 or s.duplicates_24h >= 3 or s.reviewed_7d >= 6
  order by s.blocked_7d desc, s.reports_7d desc;
end $$;

-- What a moderator may know about an account: public profile, its restrictions and its decisions. Never its email.
create or replace function public.account_overview(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'profile', (select to_jsonb(x) from (select id, username, display_name, bio, role, is_beta, created_at, moderation_status from public.profiles where id = p_user) x),
    'restrictions', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]') from public.account_restrictions r where r.user_id = p_user),
    'recent_decisions', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc), '[]') from (
        select md.* from public.moderation_decisions md
        where (md.target_type = 'discussion' and md.target_id in (select id from public.discussions where author_id = p_user))
           or (md.target_type = 'reply' and md.target_id in (select id from public.replies where author_id = p_user))
           or (md.target_type = 'profile' and md.target_id = p_user)
        order by md.created_at desc limit 30) m)
  );
end $$;

-- Spending on automatic moderation, for the dashboard.
create or replace function public.moderation_spend()
returns table (day date, decisions bigint, cost_usd numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'Moderators only.' using errcode = '42501'; end if;
  return query select created_at::date, count(*), sum(md.cost_usd) from public.moderation_decisions md where md.source = 'ai' and md.created_at > now() - interval '14 days' group by 1 order by 1 desc;
end $$;

revoke execute on function public.moderation_queue, public.flagged_accounts, public.account_overview, public.moderation_spend from public, anon;
grant execute on function public.moderation_queue, public.flagged_accounts, public.account_overview, public.moderation_spend to authenticated;

-- The scheduler that runs the moderation worker every minute is set up per project,
-- because it needs the project's address and the worker's secret; see docs/discussions-setup.md.
