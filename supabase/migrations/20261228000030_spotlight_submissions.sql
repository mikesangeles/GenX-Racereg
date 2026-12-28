-- Additive Migration: Optional "Feature My 'I'm Running!' Card" Spotlight Submissions
-- RA 10173 Data Minimization + Private Storage Bucket (`spotlight-cards`)
-- NOTE: For PR review only. Run manually in Supabase SQL Editor after review.

-- 1. Standalone audit-ready consent table (ZERO email/phone/birthdate/address/registration_code)
create table if not exists public.spotlight_submissions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  registration_id uuid not null references public.registrations(id) on delete cascade,
  storage_path text,
  social_handle text,
  consent_version text not null default 'v1-2026-12',
  consent_given_at timestamptz not null default now(),
  featured_at timestamptz,
  revoked_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending', 'featured', 'revoked'))
);

create index if not exists spotlight_submissions_event_status_idx
  on public.spotlight_submissions (event_id, status, consent_given_at desc);

create index if not exists spotlight_submissions_registration_idx
  on public.spotlight_submissions (registration_id, consent_given_at desc);

alter table public.spotlight_submissions enable row level security;

drop policy if exists "spotlight_submissions_staff_read" on public.spotlight_submissions;
drop policy if exists "spotlight_submissions_staff_update" on public.spotlight_submissions;
drop policy if exists "spotlight_submissions_staff_delete" on public.spotlight_submissions;

-- NO anon/public policies: runner submissions & withdrawals go strictly through
-- the verified server API route (/api/virtual/spotlight) using service_role
-- after checking exact registration_code and age >= 18.
create policy "spotlight_submissions_staff_read"
  on public.spotlight_submissions for select
  to authenticated
  using (public.is_super_admin() or public.can_manage_event(event_id));

create policy "spotlight_submissions_staff_update"
  on public.spotlight_submissions for update
  to authenticated
  using (public.is_super_admin() or public.can_manage_event(event_id))
  with check (public.is_super_admin() or public.can_manage_event(event_id));

create policy "spotlight_submissions_staff_delete"
  on public.spotlight_submissions for delete
  to authenticated
  using (public.is_super_admin() or public.can_manage_event(event_id));

grant select, update, delete on public.spotlight_submissions to authenticated;
grant all on public.spotlight_submissions to service_role;

-- 2. Private storage bucket: spotlight-cards (exact split_part() event-scoped RLS)
insert into storage.buckets (id, name, public)
values ('spotlight-cards', 'spotlight-cards', false)
on conflict (id) do update set public = false;

drop policy if exists "spotlight_cards_scoped_read" on storage.objects;
drop policy if exists "spotlight_cards_scoped_delete" on storage.objects;

-- Path format: cards/<event_slug>/<registration_id>-<timestamp>.(webp|jpg)
create policy "spotlight_cards_scoped_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'spotlight-cards'
    and (
      public.is_super_admin()
      or exists (
        select 1
        from public.events e
        where public.can_manage_event(e.id)
          and split_part(name, '/', 1) = 'cards'
          and split_part(name, '/', 2) = e.slug
      )
    )
  );

create policy "spotlight_cards_scoped_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'spotlight-cards'
    and (
      public.is_super_admin()
      or exists (
        select 1
        from public.events e
        where public.can_manage_event(e.id)
          and split_part(name, '/', 1) = 'cards'
          and split_part(name, '/', 2) = e.slug
      )
    )
  );
