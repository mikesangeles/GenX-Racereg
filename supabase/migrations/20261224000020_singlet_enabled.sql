-- 20261224000020_singlet_enabled.sql
-- Adds singlet_enabled toggle (default true) so organizers can offer:
-- 1) Both Singlet & Finisher Shirt (default)
-- 2) Singlet Only (finisher_shirt_enabled = false)
-- 3) Finisher Shirt Only (singlet_enabled = false, finisher_shirt_enabled = true)

alter table public.events
  add column if not exists singlet_enabled boolean not null default true;

alter table public.onboarding_submissions
  add column if not exists singlet_enabled boolean not null default true;
