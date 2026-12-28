-- Additive Migration: Add card_type column to spotlight_submissions
-- Reuses existing spotlight_submissions table & private spotlight-cards bucket
-- Existing rows automatically default to 'sendoff'.
-- NOTE: For PR review only. Run manually in Supabase SQL Editor after review.

alter table public.spotlight_submissions
  add column if not exists card_type text not null default 'sendoff'
    check (card_type in ('sendoff', 'checkin'));

create index if not exists spotlight_submissions_event_type_status_idx
  on public.spotlight_submissions (event_id, card_type, status, consent_given_at desc);

create index if not exists spotlight_submissions_reg_type_idx
  on public.spotlight_submissions (registration_id, card_type, consent_given_at desc);
