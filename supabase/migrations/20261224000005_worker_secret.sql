-- The password the scheduler shows the moderation worker. The database makes
-- it and keeps it encrypted in Supabase Vault, so no person ever handles it.
-- The worker asks this function whether a caller's password is right.
create function public.is_worker_secret(p_secret text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'moderation_secret';
  return coalesce(length(v_secret) >= 32 and v_secret = p_secret, false);
end $$;
revoke all on function public.is_worker_secret(text) from public, anon, authenticated;
grant execute on function public.is_worker_secret(text) to service_role;

-- Vault exists on Supabase but not in the local test database.
do $$
begin
  if to_regclass('vault.secrets') is not null then
    if not exists (select 1 from vault.secrets where name = 'moderation_secret') then
      perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'moderation_secret', 'Shown by the scheduler to the moderation worker');
    end if;
  end if;
end $$;

-- Supabase gives new tables a few extra default permissions. Nothing in the
-- app uses them, and emptying a table would skip row-level security.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
