-- Explicit PostgreSQL Data API grants required on Supabase projects (Oct 2026+ default)
-- Safe and idempotent to run on existing databases

grant usage on schema public to anon, authenticated, service_role;

grant execute on function public.is_super_admin() to anon, authenticated, service_role;
grant execute on function public.can_manage_event(uuid) to anon, authenticated, service_role;
grant execute on function public.get_event_availability(uuid) to anon, authenticated, service_role;
grant execute on function public.submit_race_registration(
  uuid, uuid, uuid, text, text, text, text, date, text, text, text, text, text, boolean, timestamptz
) to anon, authenticated, service_role;
grant execute on function public.lookup_race_pass(text, text) to anon, authenticated, service_role;

-- Public read access (still filtered strictly by RLS policies)
grant select on
  public.events,
  public.race_categories,
  public.shirt_sizes
to anon;

-- Authenticated Super Admin & Race Organizers (RLS scopes organizers strictly to assigned events)
grant select, insert, update, delete on
  public.profiles,
  public.events,
  public.event_organizers,
  public.race_categories,
  public.shirt_sizes,
  public.registrations
to authenticated;

-- Server-side admin client (SUPABASE_SERVICE_ROLE_KEY / sb_secret_...)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
