-- 20261226000022_virtual_run_platform.sql
-- Non-breaking Philippine-standard Virtual Run platform migration.
-- Preserves existing event_type='regular' (physical) events, QR Race Passes,
-- Crew PIN /scan, and private race-receipts signed-URL security.

-- -------------------------------------------------------------------------
-- 1. Optional Virtual Run configuration columns on public.events
-- -------------------------------------------------------------------------
alter table public.events
  add column if not exists virtual_mode text not null default 'cumulative'
    check (virtual_mode in ('single', 'cumulative', 'both')),
  add column if not exists challenge_start_date timestamptz null,
  add column if not exists challenge_end_date timestamptz null,
  add column if not exists submission_grace_days integer not null default 3
    check (submission_grace_days >= 0),
  add column if not exists allow_free_digital_tier boolean not null default true,
  add column if not exists upgrade_preorder_close_at timestamptz null,
  add column if not exists engraving_cutoff_at timestamptz null,
  add column if not exists shipping_rates_json jsonb not null
    default '{"NCR":100,"Luzon":100,"Visayas":120,"Mindanao":130,"Island":150}'::jsonb,
  add column if not exists no_completion_no_reward boolean not null default true,
  add column if not exists medal_only_price_php numeric(10, 2) not null default 499,
  add column if not exists medal_shirt_price_php numeric(10, 2) not null default 799;

-- -------------------------------------------------------------------------
-- 2. Virtual Run tracking & fulfillment columns on public.registrations
-- -------------------------------------------------------------------------
alter table public.registrations
  add column if not exists medal_interest_waitlist boolean not null default false,
  add column if not exists reward_tier text not null default 'standard'
    check (reward_tier in ('standard', 'digital_free', 'medal_only', 'medal_shirt')),
  add column if not exists verified_km numeric(10, 2) not null default 0,
  add column if not exists virtual_finisher_verified boolean not null default false,
  add column if not exists virtual_finisher_verified_at timestamptz null,
  add column if not exists shipping_region text not null default '',
  add column if not exists engraving_name text not null default '',
  add column if not exists fulfillment_status text not null default 'none'
    check (fulfillment_status in (
      'none',
      'awaiting_upgrade_payment',
      'preorder_paid',
      'in_production',
      'packed',
      'shipped',
      'delivered'
    )),
  add column if not exists courier text not null default '',
  add column if not exists tracking_number text not null default '',
  add column if not exists shipped_at timestamptz null;

-- -------------------------------------------------------------------------
-- 3. New table: public.virtual_run_logs
-- -------------------------------------------------------------------------
create table if not exists public.virtual_run_logs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  registration_id uuid not null references public.registrations(id) on delete cascade,
  run_date date not null,
  distance_km numeric(10, 2) not null check (distance_km > 0),
  elapsed_seconds integer not null check (elapsed_seconds > 0),
  source_app text not null default 'Strava',
  activity_url text not null default '',
  is_treadmill boolean not null default false,
  proof_path text not null,
  pace_seconds_per_km numeric(10, 2) not null default 0,
  flag_fast_pace boolean not null default false,
  flag_duplicate boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text null,
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_virtual_run_logs_event_status
  on public.virtual_run_logs (event_id, status, created_at desc);

create index if not exists idx_virtual_run_logs_reg_created
  on public.virtual_run_logs (registration_id, created_at desc);

create index if not exists idx_virtual_run_logs_dup_check
  on public.virtual_run_logs (registration_id, run_date, distance_km, elapsed_seconds);

alter table public.virtual_run_logs enable row level security;

drop policy if exists "virtual_run_logs_staff_select" on public.virtual_run_logs;
drop policy if exists "virtual_run_logs_staff_update" on public.virtual_run_logs;
drop policy if exists "virtual_run_logs_staff_delete" on public.virtual_run_logs;

-- Only authenticated event staff (or Super Admin) can read/update/delete logs directly.
-- Runners submit and view their own logs exclusively via verified server API routes
-- requiring their exact registration_code.
create policy "virtual_run_logs_staff_select"
  on public.virtual_run_logs for select
  to authenticated
  using (public.is_super_admin() or public.can_manage_event(event_id));

create policy "virtual_run_logs_staff_update"
  on public.virtual_run_logs for update
  to authenticated
  using (public.is_super_admin() or public.can_manage_event(event_id))
  with check (public.is_super_admin() or public.can_manage_event(event_id));

create policy "virtual_run_logs_staff_delete"
  on public.virtual_run_logs for delete
  to authenticated
  using (public.is_super_admin() or public.can_manage_event(event_id));

grant select, update, delete on public.virtual_run_logs to authenticated;
grant all on public.virtual_run_logs to service_role;

-- -------------------------------------------------------------------------
-- 4. NEW private storage bucket: virtual-proofs (exact split_part() RLS)
-- -------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('virtual-proofs', 'virtual-proofs', false)
on conflict (id) do update set public = false;

drop policy if exists "virtual_proofs_scoped_read" on storage.objects;
drop policy if exists "virtual_proofs_admin_delete" on storage.objects;

-- NO anon/public SELECT or INSERT policies: uploads go strictly through the
-- verified server API route (/api/virtual/logs) using service_role after
-- validating registration_code and grace window.
-- Authenticated staff can view ONLY proof screenshots for events they manage
-- via short-lived signed URLs.
create policy "virtual_proofs_scoped_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'virtual-proofs'
    and (
      public.is_super_admin()
      or exists (
        select 1
        from public.events e
        where public.can_manage_event(e.id)
          and split_part(name, '/', 1) = 'proofs'
          and split_part(name, '/', 2) = e.slug
      )
    )
  );

create policy "virtual_proofs_admin_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'virtual-proofs'
    and public.is_super_admin()
  );

-- -------------------------------------------------------------------------
-- 5. Public-safe Virtual Leaderboard RPC (zero PII)
-- -------------------------------------------------------------------------
create or replace function public.get_virtual_leaderboard(p_event_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with ranked as (
    select
      r.id,
      case
        when position(' ' in trim(r.full_name)) > 0 then
          split_part(trim(r.full_name), ' ', 1) || ' ' ||
          upper(left(regexp_replace(trim(r.full_name), '.*\s+', ''), 1)) || '.'
        else
          left(trim(r.full_name), 1) || '***'
      end as display_name,
      c.name as category_name,
      c.distance_label,
      greatest(
        1::numeric,
        coalesce(
          nullif(regexp_replace(coalesce(c.distance_label, c.name), '[^0-9.]', '', 'g'), '')::numeric,
          10::numeric
        )
      ) as target_km,
      coalesce(r.verified_km, 0)::numeric(10, 2) as verified_km,
      coalesce(r.virtual_finisher_verified, false) as finisher_verified,
      r.created_at
    from public.registrations r
    join public.events e on e.id = r.event_id
    join public.race_categories c on c.id = r.category_id
    where e.slug = p_event_slug
      and e.event_type = 'virtual'
      and r.status = 'approved'
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'rank', row_num,
        'display_name', display_name,
        'category_name', category_name,
        'distance_label', distance_label,
        'target_km', target_km,
        'verified_km', verified_km,
        'progress_pct', least(100, round((verified_km / target_km) * 100, 1)),
        'finisher_verified', finisher_verified
      )
      order by row_num asc
    ),
    '[]'::jsonb
  )
  from (
    select
      *,
      row_number() over (
        order by finisher_verified desc, verified_km desc, created_at asc
      ) as row_num
    from ranked
  ) t;
$$;

grant execute on function public.get_virtual_leaderboard(text) to anon, authenticated, service_role;

-- -------------------------------------------------------------------------
-- 6. Update lookup_race_pass to include virtual run & fulfillment fields
--    while keeping exact RA 10173 masking rules intact
-- -------------------------------------------------------------------------
create or replace function public.lookup_race_pass(
  p_query text,
  p_event_slug text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_q text := trim(coalesce(p_query, ''));
  v_digits text;
  v_results jsonb;
begin
  if v_q = '' then
    return '[]'::jsonb;
  end if;

  v_digits := regexp_replace(v_q, '\D', '', 'g');

  select coalesce(
    jsonb_agg(
      case
        when (
          upper(r.registration_code) = upper(v_q)
          or upper(coalesce(r.group_id, '')) = upper(v_q)
        ) then jsonb_build_object(
          'is_masked', false,
          'id', r.id,
          'registration_code', r.registration_code,
          'group_id', r.group_id,
          'event_slug', e.slug,
          'event_title', e.title,
          'event_type', coalesce(e.event_type, 'regular'),
          'event_date', e.event_date,
          'gun_start_note', e.gun_start_note,
          'venue', e.venue,
          'city', e.city,
          'organizer_name', e.organizer_name,
          'organizer_contact', e.organizer_contact,
          'category_name', c.name,
          'distance_label', c.distance_label,
          'shirt_size_code', s.size_code,
          'shirt_size_label', s.size_label,
          'finisher_shirt_size', coalesce(r.finisher_shirt_size, ''),
          'bib_number', r.bib_number,
          'full_name', r.full_name,
          'email', r.email,
          'phone', r.phone,
          'pricing_tier', r.pricing_tier,
          'race_fee_php', r.race_fee_php,
          'admin_fee_php', r.admin_fee_php,
          'organizer_absorbs_admin_fee', coalesce(e.organizer_absorbs_admin_fee, false),
          'shipping_fee_php', r.shipping_fee_php,
          'claiming_method', r.claiming_method,
          'shipping_address', r.shipping_address,
          'shipping_region', coalesce(r.shipping_region, ''),
          'discount_type', r.discount_type,
          'discount_id_number', r.discount_id_number,
          'discount_amount_php', r.discount_amount_php,
          'promo_free_slot', r.promo_free_slot,
          'total_fee_php', r.total_fee_php,
          'gcash_ref_no', r.gcash_ref_no,
          'waiver_accepted_at', r.waiver_accepted_at,
          'status', r.status,
          'rejection_reason', r.rejection_reason,
          'kit_claimed', r.kit_claimed,
          'kit_claimed_at', r.kit_claimed_at,
          'medal_interest_waitlist', coalesce(r.medal_interest_waitlist, false),
          'reward_tier', coalesce(r.reward_tier, 'standard'),
          'verified_km', coalesce(r.verified_km, 0),
          'virtual_finisher_verified', coalesce(r.virtual_finisher_verified, false),
          'virtual_finisher_verified_at', r.virtual_finisher_verified_at,
          'engraving_name', coalesce(r.engraving_name, ''),
          'fulfillment_status', coalesce(r.fulfillment_status, 'none'),
          'courier', coalesce(r.courier, ''),
          'tracking_number', coalesce(r.tracking_number, ''),
          'shipped_at', r.shipped_at,
          'virtual_mode', coalesce(e.virtual_mode, 'cumulative'),
          'challenge_start_date', e.challenge_start_date,
          'challenge_end_date', e.challenge_end_date,
          'submission_grace_days', coalesce(e.submission_grace_days, 3),
          'allow_free_digital_tier', coalesce(e.allow_free_digital_tier, true),
          'upgrade_preorder_close_at', e.upgrade_preorder_close_at,
          'engraving_cutoff_at', e.engraving_cutoff_at,
          'shipping_rates_json', coalesce(e.shipping_rates_json, '{"NCR":100,"Luzon":100,"Visayas":120,"Mindanao":130,"Island":150}'::jsonb),
          'no_completion_no_reward', coalesce(e.no_completion_no_reward, true),
          'medal_only_price_php', coalesce(e.medal_only_price_php, 499),
          'medal_shirt_price_php', coalesce(e.medal_shirt_price_php, 799),
          'created_at', r.created_at
        )
        else jsonb_build_object(
          'is_masked', true,
          'id', 'masked-' || right(r.id::text, 8),
          'registration_code',
            case
              when length(r.registration_code) > 3 then 'GENX-•••' || right(r.registration_code, 3)
              else 'GENX-••••'
            end,
          'group_id', null,
          'event_slug', e.slug,
          'event_title', e.title,
          'event_type', coalesce(e.event_type, 'regular'),
          'event_date', e.event_date,
          'gun_start_note', e.gun_start_note,
          'venue', e.venue,
          'city', e.city,
          'organizer_name', e.organizer_name,
          'organizer_contact', e.organizer_contact,
          'category_name', c.name,
          'distance_label', c.distance_label,
          'shirt_size_code', '—',
          'shirt_size_label', '',
          'bib_number', case when r.bib_number is not null and r.bib_number <> '' then 'Assigned' else '' end,
          'full_name', public.mask_name_ra10173(r.full_name),
          'email', public.mask_email_ra10173(r.email),
          'phone',
            case
              when length(regexp_replace(r.phone, '\D', '', 'g')) >= 3
                then '••••' || right(regexp_replace(r.phone, '\D', '', 'g'), 3)
              else '••••'
            end,
          'pricing_tier', '',
          'race_fee_php', 0,
          'admin_fee_php', 0,
          'organizer_absorbs_admin_fee', coalesce(e.organizer_absorbs_admin_fee, false),
          'shipping_fee_php', 0,
          'claiming_method', r.claiming_method,
          'shipping_address', '',
          'discount_type', 'none',
          'discount_id_number', '',
          'discount_amount_php', 0,
          'promo_free_slot', false,
          'total_fee_php', 0,
          'gcash_ref_no',
            case
              when length(r.gcash_ref_no) >= 4 then '••••' || right(r.gcash_ref_no, 4)
              else '••••'
            end,
          'waiver_accepted_at', '',
          'status', r.status,
          'rejection_reason', r.rejection_reason,
          'kit_claimed', r.kit_claimed,
          'kit_claimed_at', r.kit_claimed_at,
          'created_at', r.created_at
        )
      end
      order by r.created_at desc
    ),
    '[]'::jsonb
  )
  into v_results
  from public.registrations r
  join public.events e on e.id = r.event_id
  join public.race_categories c on c.id = r.category_id
  join public.shirt_sizes s on s.id = r.shirt_size_id
  where (p_event_slug is null or e.slug = p_event_slug)
    and (
      upper(r.registration_code) = upper(v_q)
      or upper(coalesce(r.group_id, '')) = upper(v_q)
      or lower(r.email) = lower(v_q)
      or upper(r.gcash_ref_no) = upper(v_q)
      or (length(v_digits) >= 7 and regexp_replace(r.phone, '\D', '', 'g') = v_digits)
    );

  return v_results;
end;
$$;

grant execute on function public.lookup_race_pass(text, text) to anon, authenticated, service_role;
