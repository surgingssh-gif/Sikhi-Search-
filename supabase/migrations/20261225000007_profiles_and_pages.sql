-- Profile pictures from Sikhe's own set, saved pages, and one discussion for
-- any page worth talking about: a news story, a shabad (so each day's
-- Hukamnama too), an event in Sikh history, or a history article.

-- What a page is called in the database. The address people open is worked out
-- from this by the app, never taken from what someone sent.
create function public.is_page_key(k text) returns boolean
language sql immutable as $$
  select k ~ '^(\d{4}-\d{2}-\d{2}/[a-z0-9-]{1,80}|shabad/[1-9]\d{0,6}|history/[a-z0-9-]{1,80}|article/\S{1,150})$'
$$;
alter table public.discussions drop constraint discussions_article_key_check;
alter table public.discussions add constraint discussions_article_key_check check (article_key is null or public.is_page_key(article_key));

-- ------------------------------------------------------------------ pictures

-- A picture is the name of one of the app's own ("sikhe:lotus"). Addresses of
-- pictures elsewhere are no longer taken: they could show anything, change
-- after they were checked, or record who looked.
alter table public.profiles drop constraint profiles_avatar_url_check;
alter table public.profiles add constraint profiles_avatar_url_check check (avatar_url is null or avatar_url ~ '^sikhe:[a-z-]{2,30}$');

-- So a picture needs no checking: choosing one doesn't hide a name that was
-- already approved, and it shows while a name is being checked.
create or replace view public.public_profiles with (security_invoker = false) as
  select id, username, case when moderation_status = 'approved' then display_name end as display_name,
         avatar_url,
         case when moderation_status = 'approved' then bio end as bio,
         role in ('moderator', 'admin') as is_moderator, public_history, created_at
  from public.profiles where deleted_at is null;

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
      when profiles.display_name is distinct from excluded.display_name or profiles.bio is distinct from excluded.bio or profiles.username is distinct from excluded.username
      then 'pending'::public.content_status else profiles.moderation_status end
  returning * into result;
  return result;
end $$;

-- ------------------------------------------------------------------ saved pages

create table public.saved_pages (
  user_id uuid not null references public.profiles (id) on delete cascade,
  page_key text not null check (public.is_page_key(page_key)),
  title text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (user_id, page_key)
);
alter table public.saved_pages enable row level security;
create policy "own saved pages" on public.saved_pages for select using (user_id = auth.uid());

create function public.set_saved_page(p_key text, p_title text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = uid and deleted_at is null) then raise exception 'Choose a username first.' using errcode = '28000'; end if;
  if not p_on then
    delete from public.saved_pages where user_id = uid and page_key = p_key;
    return;
  end if;
  if (select count(*) from public.saved_pages where user_id = uid) >= 1000 then raise exception 'You have saved 1,000 pages. Remove some to save more.' using errcode = '54000'; end if;
  insert into public.saved_pages (user_id, page_key, title) values (uid, p_key, left(public.clean_text(p_title), 200)) on conflict do nothing;
end $$;

-- A deleted account keeps no saved pages.
create function public.forget_saved_pages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then delete from public.saved_pages where user_id = new.id; end if;
  return new;
end $$;
create trigger profiles_forget_saved_pages after update of deleted_at on public.profiles for each row execute function public.forget_saved_pages();

revoke all on public.saved_pages from anon, authenticated;
grant select on public.saved_pages to authenticated;
revoke execute on function public.set_saved_page, public.forget_saved_pages, public.is_page_key from public, anon, authenticated;
grant execute on function public.set_saved_page to authenticated;
-- The moderation worker updates discussions, which runs the check on their page.
grant execute on function public.is_page_key to service_role;
