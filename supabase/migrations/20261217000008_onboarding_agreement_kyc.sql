-- Add organizer Messenger link, Government ID upload, and timestamped Agreement columns
alter table public.onboarding_submissions
  add column if not exists organizer_messenger_url text not null default '',
  add column if not exists organizer_id_url text not null default '',
  add column if not exists agreement_accepted boolean not null default false,
  add column if not exists agreement_accepted_at timestamptz;
