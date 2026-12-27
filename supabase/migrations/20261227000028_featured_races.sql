-- Safe additive migration: Featured Races (pin up to 3 events on homepage)
alter table public.events
  add column if not exists is_featured boolean not null default false,
  add column if not exists featured_order integer null;

alter table public.events
  drop constraint if exists events_featured_order_range;

alter table public.events
  add constraint events_featured_order_range
  check (featured_order is null or (featured_order between 1 and 3));

create index if not exists idx_events_featured
  on public.events (is_featured, featured_order, event_date)
  where is_featured = true;
