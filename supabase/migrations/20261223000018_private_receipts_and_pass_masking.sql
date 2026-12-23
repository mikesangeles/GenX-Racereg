-- =========================================================================
-- POST-DEPLOY MIGRATION (Run AFTER pre-check + frontend PR deployment)
-- =========================================================================
-- 1) Sets `race-receipts` bucket to PRIVATE
-- 2) Replaces public SELECT policy with exact split_part() event-scoped RLS
-- 3) Restricts DELETE on `race-receipts` to Super Admin (RA 10173 requests)
-- 4) Masks PII in `lookup_race_pass` when queried without exact reg/group code

-- -------------------------------------------------------------------------
-- 1. Storage: Move race-receipts to PRIVATE + exact split_part() RLS
-- -------------------------------------------------------------------------
update storage.buckets
set public = false
where id = 'race-receipts';

drop policy if exists "race_receipts_read" on storage.objects;
drop policy if exists "race_receipts_public_upload" on storage.objects;
drop policy if exists "race_receipts_upload" on storage.objects;
drop policy if exists "race_receipts_scoped_read" on storage.objects;
drop policy if exists "race_receipts_admin_delete" on storage.objects;

-- Allow anon/authenticated INSERT during registration & onboarding
-- Strictly limited to receipts/ prefix.
create policy "race_receipts_upload"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'race-receipts'
    and split_part(name, '/', 1) = 'receipts'
  );

-- Authenticated SELECT:
-- - Super Admin can read all objects (receipts, discount IDs, onboarding IDs)
-- - Event organizers can read ONLY receipts & discount IDs for events they manage
-- Uses exact split_part() matching to avoid LIKE wildcard edge cases (_, %).
create policy "race_receipts_scoped_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'race-receipts'
    and (
      public.is_super_admin()
      or exists (
        select 1
        from public.events e
        where public.can_manage_event(e.id)
          and (
            -- GCash receipts: receipts/<event_slug>/<file>
            (
              split_part(name, '/', 1) = 'receipts'
              and split_part(name, '/', 2) = e.slug
            )
            -- Discount IDs: receipts/discount-ids/<event_slug>/<file>
            or (
              split_part(name, '/', 1) = 'receipts'
              and split_part(name, '/', 2) = 'discount-ids'
              and split_part(name, '/', 3) = e.slug
            )
          )
      )
    )
  );

-- Only Super Admin can delete sensitive objects (e.g. RA 10173 deletion requests)
create policy "race_receipts_admin_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'race-receipts'
    and public.is_super_admin()
  );

-- -------------------------------------------------------------------------
-- 2. RA 10173: Mask PII in lookup_race_pass unless exact code/group matches
-- -------------------------------------------------------------------------
create or replace function public.mask_name_ra10173(p_name text)
returns text
language sql
immutable
as $$
  select coalesce(
    string_agg(
      case
        when length(w) <= 1 then w
        else left(w, 1) || repeat('*', greatest(2, length(w) - 1))
      end,
      ' '
    ),
    ''
  )
  from regexp_split_to_table(trim(coalesce(p_name, '')), '\s+') as w
  where w <> '';
$$;

create or replace function public.mask_email_ra10173(p_email text)
returns text
language plpgsql
immutable
as $$
declare
  v_parts text[];
begin
  if coalesce(p_email, '') = '' or position('@' in p_email) = 0 then
    return '';
  end if;
  v_parts := string_to_array(trim(p_email), '@');
  return left(v_parts[1], 1) || '***@' || v_parts[2];
end;
$$;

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
        -- Full unmasked pass ONLY when exact registration_code or group_id is provided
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
          'bib_number', r.bib_number,
          'full_name', r.full_name,
          'email', r.email,
          'phone', r.phone,
          'pricing_tier', r.pricing_tier,
          'race_fee_php', r.race_fee_php,
          'admin_fee_php', r.admin_fee_php,
          'shipping_fee_php', r.shipping_fee_php,
          'claiming_method', r.claiming_method,
          'shipping_address', r.shipping_address,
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
          'created_at', r.created_at
        )
        -- Masked summary for email / mobile / GCash ref # lookups (RA 10173)
        -- Does not expose real UUID, full registration_code, payment amounts,
        -- shipping address, discount ID, waiver timestamp, or scannable QR.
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
