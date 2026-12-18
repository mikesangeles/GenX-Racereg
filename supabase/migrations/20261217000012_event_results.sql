-- Race results: one row per finisher, uploaded by the organizer via CSV
create table if not exists public.event_results (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  bib text not null default '',
  runner_name text not null,
  category text not null default '',
  gender text not null default '',
  finish_time text not null,
  finish_seconds integer not null,
  overall_rank integer not null,
  category_rank integer not null,
  created_at timestamptz not null default now()
);

create index if not exists event_results_event_idx
  on public.event_results (event_id, overall_rank);

alter table public.event_results enable row level security;

drop policy if exists "event_results public read" on public.event_results;
create policy "event_results public read" on public.event_results
  for select
  using (
    exists (
      select 1 from public.events e
      where e.id = event_results.event_id
        and (e.status in ('published', 'closed') or public.can_manage_event(e.id))
    )
  );

drop policy if exists "event_results manage insert" on public.event_results;
create policy "event_results manage insert" on public.event_results
  for insert
  with check (public.can_manage_event(event_id));

drop policy if exists "event_results manage delete" on public.event_results;
create policy "event_results manage delete" on public.event_results
  for delete
  using (public.can_manage_event(event_id));

grant select on public.event_results to anon, authenticated;
grant insert, delete on public.event_results to authenticated;
grant all on public.event_results to service_role;
