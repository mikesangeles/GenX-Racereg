-- Allow 'archived' event status and keep 'closed' events publicly readable (with registration blocked)

alter table public.events
  drop constraint if exists events_status_check;

alter table public.events
  add constraint events_status_check
  check (status in ('draft', 'published', 'closed', 'archived'));

drop policy if exists "events_public_read_published" on public.events;
create policy "events_public_read_published"
  on public.events for select
  to anon, authenticated
  using (status in ('published', 'closed') or public.can_manage_event(id));

drop policy if exists "categories_public_read" on public.race_categories;
create policy "categories_public_read"
  on public.race_categories for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and (e.status in ('published', 'closed') or public.can_manage_event(e.id))
    )
  );

drop policy if exists "shirts_public_read" on public.shirt_sizes;
create policy "shirts_public_read"
  on public.shirt_sizes for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and (e.status in ('published', 'closed') or public.can_manage_event(e.id))
    )
  );
