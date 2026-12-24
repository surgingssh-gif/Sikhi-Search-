-- New Supabase projects give the server role no access to tables by default,
-- so the moderation worker gets exactly what it needs: read what it screens,
-- set the outcome, and record the decision. It can't change what people wrote.
grant select on public.app_settings, public.discussions, public.replies, public.profiles, public.topics, public.polls, public.reports, public.moderation_decisions to service_role;
grant insert on public.moderation_decisions to service_role;
grant update (status, status_reason) on public.discussions, public.replies to service_role;
grant update (moderation_status) on public.profiles to service_role;
