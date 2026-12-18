-- Organizer Onboarding & Asset Intake Portal
create table if not exists public.onboarding_submissions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  organizer_name text not null,
  organizer_email text not null,
  organizer_contact text not null default '',
  organizer_messenger_url text not null default '',
  organizer_id_url text not null default '',
  event_title text not null,
  event_date timestamptz,
  venue text not null default '',
  city text not null default '',
  request_promo_kit boolean not null default true,
  notes text not null default '',
  poster_url text not null default '',
  gcash_qr_url text not null default '',
  entitlement_images jsonb not null default '[]'::jsonb,
  agreement_accepted boolean not null default false,
  agreement_accepted_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'reviewed', 'published')),
  created_at timestamptz not null default now()
);

alter table public.onboarding_submissions enable row level security;

drop policy if exists "onboarding_super_admin_all" on public.onboarding_submissions;
create policy "onboarding_super_admin_all"
  on public.onboarding_submissions for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant select, update, delete on public.onboarding_submissions to authenticated;
grant all on public.onboarding_submissions to service_role;
