-- Add entitlement_images jsonb column to events for singlet, finisher shirt, medal, and trophy previews

alter table public.events
  add column if not exists entitlement_images jsonb not null default '[]'::jsonb;
