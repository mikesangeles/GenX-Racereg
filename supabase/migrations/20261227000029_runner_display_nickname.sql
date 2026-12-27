-- =========================================================================
-- Optional Runner Nickname / Display Name & Leaderboard Visibility
-- (Virtual Run E-Bib, E-Certificate & Leaderboard — zero PII exposed)
-- =========================================================================

alter table public.registrations
  add column if not exists display_nickname text null,
  add column if not exists leaderboard_visibility text not null default 'first_last_initial';

alter table public.registrations
  drop constraint if exists registrations_display_nickname_len;

alter table public.registrations
  add constraint registrations_display_nickname_len
  check (display_nickname is null or char_length(display_nickname) <= 24);

alter table public.registrations
  drop constraint if exists registrations_leaderboard_visibility_check;

alter table public.registrations
  add constraint registrations_leaderboard_visibility_check
  check (leaderboard_visibility in ('first_last_initial', 'nickname', 'full_name', 'anonymous'));

-- -------------------------------------------------------------------------
-- Public-safe Virtual Leaderboard RPC (zero email, phone, address, GCash ref)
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
        when r.leaderboard_visibility = 'anonymous' then
          upper(left(coalesce(nullif(trim(r.full_name), ''), 'R'), 1)) || '***'
        when r.leaderboard_visibility = 'full_name' then
          trim(r.full_name)
        when r.leaderboard_visibility = 'nickname'
          and nullif(trim(coalesce(r.display_nickname, '')), '') is not null then
          trim(r.display_nickname)
        when position(' ' in trim(r.full_name)) > 0 then
          split_part(trim(r.full_name), ' ', 1) || ' ' ||
          upper(left(regexp_replace(trim(r.full_name), '.*\s+', ''), 1)) || '.'
        else
          upper(left(coalesce(nullif(trim(r.full_name), ''), 'R'), 1)) || '***'
      end as display_name,
      nullif(trim(coalesce(r.club_name, '')), '') as club_name,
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
        'club_name', club_name,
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
-- Update lookup_race_pass UNMASKED branch only (chunked under 100 args)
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
        ) then
          jsonb_build_object(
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
            'display_nickname', r.display_nickname,
            'leaderboard_visibility', coalesce(r.leaderboard_visibility, 'first_last_initial'),
            'email', r.email,
            'phone', r.phone
          )
          || jsonb_build_object(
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
            'created_at', r.created_at
          )
          || jsonb_build_object(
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
            'upgrade_preorder_open_at', e.upgrade_preorder_open_at,
            'upgrade_preorder_close_at', e.upgrade_preorder_close_at,
            'engraving_cutoff_at', e.engraving_cutoff_at,
            'shipping_rates_json', coalesce(e.shipping_rates_json, '{"NCR":100,"Luzon":100,"Visayas":120,"Mindanao":130,"Island":150}'::jsonb),
            'no_completion_no_reward', coalesce(e.no_completion_no_reward, true),
            'medal_only_price_php', coalesce(e.medal_only_price_php, 595),
            'medal_shirt_price_php', coalesce(e.medal_shirt_price_php, 1095),
            'gcash_qr_url', coalesce(e.gcash_qr_url, ''),
            'gcash_account_name', coalesce(e.gcash_account_name, ''),
            'gcash_number', coalesce(e.gcash_number, ''),
            'certificate_template_url', e.certificate_template_url,
            'certificate_layout', e.certificate_layout,
            'ebib_template_url', e.ebib_template_url,
            'ebib_layout', e.ebib_layout
          )
        else
          jsonb_build_object(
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
              end
          )
          || jsonb_build_object(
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
