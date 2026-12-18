-- Grant service_role and authenticated permissions on onboarding_submissions
grant usage on schema public to anon, authenticated, service_role;
grant select, update, delete on public.onboarding_submissions to authenticated;
grant all on public.onboarding_submissions to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
