-- Photographer / photo album links per event (label, url, optional logo)
alter table public.events
  add column if not exists photo_links jsonb not null default '[]'::jsonb;
