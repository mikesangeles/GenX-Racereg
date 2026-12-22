-- Server-synced per-category gun start timers (managed via Crew PIN API routes, service_role only)
create table if not exists public.event_category_timers (
  event_id uuid not null references public.events(id) on delete cascade,
  category_id uuid not null references public.race_categories(id) on delete cascade,
  gun_started_at timestamptz,
  is_running boolean not null default false,
  accumulated_seconds integer not null default 0 check (accumulated_seconds >= 0),
  updated_at timestamptz not null default now(),
  primary key (event_id, category_id)
);

alter table public.event_category_timers enable row level security;

revoke all on public.event_category_timers from anon, authenticated;
grant all on public.event_category_timers to service_role;
