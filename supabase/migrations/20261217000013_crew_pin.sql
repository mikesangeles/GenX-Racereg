-- Private table for race-day Crew PINs (no public read access; server service_role only)
create table if not exists public.event_crew_pins (
  event_id uuid primary key references public.events(id) on delete cascade,
  pin_code text not null check (pin_code ~ '^[0-9]{4,6}$'),
  updated_at timestamptz not null default now()
);

alter table public.event_crew_pins enable row level security;

revoke all on public.event_crew_pins from anon, authenticated;
grant all on public.event_crew_pins to service_role;
