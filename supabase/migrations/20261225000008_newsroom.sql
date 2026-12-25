-- The newsroom: every story, brief, weekly briefing and ongoing-story update
-- is saved here as a draft, and only what an administrator approves is ever
-- given to the website. The code and its build logs are public, so drafts
-- are kept here and nowhere else.
--
-- The daily build signs in with a key of its own, which can do two things:
-- save drafts and read them back. It can't approve anything, and it can't
-- touch accounts or discussions. Only the key's fingerprint is kept.

create table public.newsroom_key (
  only_one boolean primary key default true check (only_one),
  fingerprint text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One row for each time the desk wrote: a day's issue is written once.
create table public.draft_runs (
  issue_date date primary key,
  cost_usd numeric not null default 0,
  log text not null default '',
  created_at timestamptz not null default now()
);

create table public.drafts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('article', 'brief', 'week', 'topic')),
  issue_date date not null,
  -- The story's address within its issue, or the ongoing story's name.
  slug text not null check (slug ~ '^[a-z0-9-]{1,120}$'),
  -- Its place in the issue: 0 is the lead.
  position integer not null default 0,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) < 400000),
  -- What the editor should look at.
  flags jsonb not null default '[]' check (jsonb_typeof(flags) = 'array'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  edited boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  check ((status = 'pending') = (decided_at is null)),
  unique (kind, issue_date, slug)
);
create index drafts_waiting on public.drafts (issue_date desc, position) where status = 'pending';

alter table public.newsroom_key enable row level security;
alter table public.draft_runs enable row level security;
alter table public.drafts enable row level security;
revoke all on public.newsroom_key, public.draft_runs, public.drafts from anon, authenticated;
grant select on public.draft_runs, public.drafts to authenticated;
create policy "administrators read drafts" on public.drafts for select to authenticated using (public.is_admin());
create policy "administrators read runs" on public.draft_runs for select to authenticated using (public.is_admin());

-- ------------------------------------------------------------------ the key

-- Makes a new key, which stops the old one working. Shown once: only its fingerprint is stored.
create function public.make_newsroom_key() returns text
language plpgsql security definer set search_path = '' as $$
declare v_key text := 'sikhe-newsroom-' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.is_admin(auth.uid()) then raise exception 'Administrators only.' using errcode = '42501'; end if;
  insert into public.newsroom_key (fingerprint, created_by) values (encode(sha256(convert_to(v_key, 'utf8')), 'hex'), auth.uid())
  on conflict (only_one) do update set fingerprint = excluded.fingerprint, created_by = excluded.created_by, created_at = now();
  perform public.audit('newsroom.key', 'newsroom', null);
  return v_key;
end $$;

create function public.newsroom_key_made() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select created_at from public.newsroom_key where public.is_admin(auth.uid())
$$;

create function public.assert_newsroom(p_key text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.newsroom_key where fingerprint = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then
    raise exception 'That newsroom key is not right.' using errcode = '42501';
  end if;
end $$;

-- ------------------------------------------------------------------ the build

-- What the build needs: the days already written, and the last month's drafts with what was decided.
create function public.newsroom_read(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_newsroom(p_key);
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(issue_date order by issue_date desc) from public.draft_runs where issue_date > current_date - 30), '[]'),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'date', issue_date, 'slug', slug, 'position', position, 'payload', payload, 'status', status) order by id)
                        from public.drafts where issue_date > current_date - 30), '[]'));
end $$;

-- Saves drafts, always as pending. What an administrator has decided is never overwritten.
-- p_run is given when a day's issue was written: {cost, log, again}.
create function public.newsroom_save(p_key text, p_date date, p_drafts jsonb, p_run jsonb default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare d jsonb; n integer := 0;
begin
  perform public.assert_newsroom(p_key);
  if jsonb_typeof(p_drafts) <> 'array' or jsonb_array_length(p_drafts) > 60 then raise exception 'Too many drafts at once.'; end if;
  if p_run is not null then
    -- Two builds can't both write the day, unless it was asked for again.
    if exists (select 1 from public.draft_runs where issue_date = p_date) and not coalesce((p_run ->> 'again')::boolean, false) then return 0; end if;
    delete from public.drafts where issue_date = p_date and kind in ('article', 'brief') and status = 'pending';
    insert into public.draft_runs (issue_date, cost_usd, log) values (p_date, coalesce((p_run ->> 'cost')::numeric, 0), left(coalesce(p_run ->> 'log', ''), 100000))
    on conflict (issue_date) do update set cost_usd = draft_runs.cost_usd + excluded.cost_usd, log = excluded.log, created_at = now();
  end if;
  for d in select * from jsonb_array_elements(p_drafts) loop
    -- A newer week, or a newer version of an ongoing story, takes the place of one still waiting.
    if d ->> 'kind' = 'week' then delete from public.drafts where kind = 'week' and status = 'pending'; end if;
    if d ->> 'kind' = 'topic' then delete from public.drafts where kind = 'topic' and slug = d ->> 'slug' and status = 'pending'; end if;
    insert into public.drafts (kind, issue_date, slug, position, payload, flags)
    values (d ->> 'kind', p_date, d ->> 'slug', coalesce((d ->> 'position')::integer, 0), d -> 'payload', coalesce(d -> 'flags', '[]'))
    on conflict (kind, issue_date, slug) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ the editor

-- Approves or turns down a draft. It can be changed back until the site next updates; what is already published stays.
create function public.decide_draft(p_id bigint, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'Administrators only.' using errcode = '42501'; end if;
  update public.drafts set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now(), decided_by = auth.uid() where id = p_id;
  if not found then raise exception 'That draft is gone: a newer one took its place. Reload the page.' using errcode = 'P0002'; end if;
  perform public.audit(case when p_approve then 'draft.approve' else 'draft.reject' end, 'draft', p_id::text);
end $$;

-- Saves the editor's changes to a draft still waiting. The version before is kept in the audit log.
create function public.edit_draft(p_id bigint, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb;
begin
  if not public.is_admin(auth.uid()) then raise exception 'Administrators only.' using errcode = '42501'; end if;
  select payload into v_old from public.drafts where id = p_id and status = 'pending' for update;
  if not found then raise exception 'Only a draft that is still waiting can be changed.' using errcode = 'P0002'; end if;
  update public.drafts set payload = p_payload, edited = true where id = p_id;
  perform public.audit('draft.edit', 'draft', p_id::text, jsonb_build_object('before', v_old));
end $$;

revoke all on function public.make_newsroom_key(), public.newsroom_key_made(), public.assert_newsroom(text), public.newsroom_read(text),
  public.newsroom_save(text, date, jsonb, jsonb), public.decide_draft(bigint, boolean), public.edit_draft(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.make_newsroom_key(), public.newsroom_key_made(), public.decide_draft(bigint, boolean), public.edit_draft(bigint, jsonb) to authenticated;
-- The build isn't signed in as anyone: its key is what lets it in.
grant execute on function public.newsroom_read(text), public.newsroom_save(text, date, jsonb, jsonb) to anon;
