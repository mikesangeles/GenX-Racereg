-- 20261223000019_organizer_absorbs_admin_fee.sql
-- Adds per-event option for organizers to absorb the flat web admin fee (All-in price).

-- 1. Add column to events and onboarding_submissions (default false = runner pays)
alter table public.events
  add column if not exists organizer_absorbs_admin_fee boolean not null default false;

alter table public.onboarding_submissions
  add column if not exists organizer_absorbs_admin_fee boolean not null default false;

-- 2. Update submit_group_registration (same signature)
create or replace function public.submit_group_registration(
  p_event_id uuid,
  p_runners jsonb,
  p_gcash_ref_no text,
  p_receipt_url text,
  p_claiming_method text default 'pickup',
  p_shipping_address text default '',
  p_waiver_accepted boolean default false,
  p_waiver_accepted_at timestamptz default now(),
  p_payment_confirmed_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_runner_count integer;
  v_is_early boolean;
  v_tier text;
  v_claiming text;
  v_shipping_addr text;
  v_group_id text;
  v_free_slots integer := 0;
  v_idx integer;
  v_item jsonb;
  v_cat public.race_categories%rowtype;
  v_shirt public.shirt_sizes%rowtype;
  v_used integer;
  v_base_fee numeric(10, 2);
  v_disc_type text;
  v_disc_amt numeric(10, 2);
  v_net_race_fee numeric(10, 2);
  v_ship_fee numeric(10, 2);
  v_charged_admin_fee numeric(10, 2);
  v_total_fee numeric(10, 2);
  v_code text;
  v_reg_id uuid;
  v_free_indices integer[] := '{}';
  v_results jsonb := '[]'::jsonb;
  v_rec record;
begin
  if not coalesce(p_waiver_accepted, false) then
    raise exception 'Digital waiver acceptance is required before registering.';
  end if;

  if p_runners is null or jsonb_typeof(p_runners) <> 'array' or jsonb_array_length(p_runners) = 0 then
    raise exception 'At least one runner is required.';
  end if;

  v_runner_count := jsonb_array_length(p_runners);
  if v_runner_count > 25 then
    raise exception 'Maximum 25 runners per group submission.';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found then
    raise exception 'Race event not found.';
  end if;
  if v_event.status <> 'published' then
    raise exception 'Registration for this event is currently closed.';
  end if;

  v_claiming := case when coalesce(p_claiming_method, 'pickup') = 'shipping' and v_event.shipping_enabled then 'shipping' else 'pickup' end;
  v_shipping_addr := case when v_claiming = 'shipping' then trim(coalesce(p_shipping_address, '')) else '' end;
  if v_claiming = 'shipping' and v_shipping_addr = '' then
    raise exception 'Delivery address is required when shipping is selected.';
  end if;

  v_is_early := v_event.early_bird_until is not null and now() <= v_event.early_bird_until;
  v_tier := case when v_is_early then 'early_bird' else 'regular' end;
  v_group_id := case when v_runner_count > 1 then 'GRP-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)) else null end;

  create temp table if not exists _tmp_group_calc (
    idx integer primary key,
    category_id uuid,
    shirt_size_id uuid,
    net_race_fee numeric(10, 2),
    disc_type text,
    disc_amt numeric(10, 2),
    promo_free boolean
  ) on commit drop;
  truncate _tmp_group_calc;

  for v_idx in 0 .. v_runner_count - 1 loop
    v_item := p_runners -> v_idx;
    select * into v_cat from public.race_categories
    where id = (v_item ->> 'category_id')::uuid and event_id = p_event_id;
    if not found then
      raise exception 'Selected race distance category is invalid.';
    end if;

    select * into v_shirt from public.shirt_sizes
    where id = (v_item ->> 'shirt_size_id')::uuid and event_id = p_event_id;
    if not found then
      raise exception 'Selected singlet/shirt size is invalid.';
    end if;

    v_base_fee := case when v_is_early then v_cat.early_bird_fee_php else v_cat.regular_fee_php end;
    v_disc_type := coalesce(nullif(trim(v_item ->> 'discount_type'), ''), 'none');
    if v_event.discount_enabled and v_disc_type in ('senior', 'pwd', 'student') then
      v_disc_amt := round((v_base_fee * (coalesce(v_event.discount_percent, 20) / 100.0))::numeric, 2);
    else
      v_disc_type := 'none';
      v_disc_amt := 0;
    end if;
    v_net_race_fee := greatest(0, v_base_fee - v_disc_amt);

    insert into _tmp_group_calc (idx, category_id, shirt_size_id, net_race_fee, disc_type, disc_amt, promo_free)
    values (v_idx, v_cat.id, v_shirt.id, v_net_race_fee, v_disc_type, v_disc_amt, false);
  end loop;

  -- Check category slot caps across existing + this group
  for v_rec in select category_id, count(*) as req_cnt from _tmp_group_calc group by category_id loop
    select * into v_cat from public.race_categories where id = v_rec.category_id;
    select count(*) into v_used from public.registrations
    where category_id = v_rec.category_id and status in ('pending', 'approved');
    if v_used + v_rec.req_cnt > v_cat.slot_cap then
      raise exception 'Not enough slots remaining for %.', v_cat.name;
    end if;
  end loop;

  -- Check shirt size caps across existing + this group
  for v_rec in select shirt_size_id, count(*) as req_cnt from _tmp_group_calc group by shirt_size_id loop
    select * into v_shirt from public.shirt_sizes where id = v_rec.shirt_size_id;
    select count(*) into v_used from public.registrations
    where shirt_size_id = v_rec.shirt_size_id and status in ('pending', 'approved');
    if v_used + v_rec.req_cnt > v_shirt.stock_cap then
      raise exception 'Not enough singlet stock remaining for size %.', v_shirt.size_code;
    end if;
  end loop;

  -- Apply Buy N Get 1 Free promo to lowest net_race_fee runner(s)
  if v_event.bulk_promo_enabled and coalesce(v_event.bulk_promo_buy_count, 10) >= 1 then
    v_free_slots := floor(v_runner_count::numeric / (v_event.bulk_promo_buy_count + 1))::integer;
    if v_free_slots > 0 then
      update _tmp_group_calc
      set promo_free = true, net_race_fee = 0
      where idx in (
        select idx from _tmp_group_calc
        order by net_race_fee asc, idx desc
        limit v_free_slots
      );
    end if;
  end if;

  -- Charge runner ₱0 web fee when organizer absorbs it; keep admin_fee_php recorded for billing
  v_charged_admin_fee := case when coalesce(v_event.organizer_absorbs_admin_fee, false) then 0 else v_event.admin_fee_php end;

  for v_idx in 0 .. v_runner_count - 1 loop
    v_item := p_runners -> v_idx;
    select * into v_rec from _tmp_group_calc where idx = v_idx;
    select * into v_cat from public.race_categories where id = v_rec.category_id;
    select * into v_shirt from public.shirt_sizes where id = v_rec.shirt_size_id;

    v_ship_fee := case when v_claiming = 'shipping' and v_idx = 0 then coalesce(v_event.shipping_fee_php, 0) else 0 end;
    v_total_fee := v_rec.net_race_fee + v_charged_admin_fee + v_ship_fee;
    v_code := 'GENX-' || upper(substr(md5(random()::text || clock_timestamp()::text || v_idx::text), 1, 6));

    insert into public.registrations (
      event_id,
      category_id,
      shirt_size_id,
      registration_code,
      group_id,
      full_name,
      email,
      phone,
      gender,
      birthdate,
      club_name,
      emergency_contact_name,
      emergency_contact_phone,
      pricing_tier,
      race_fee_php,
      admin_fee_php,
      shipping_fee_php,
      claiming_method,
      shipping_address,
      discount_type,
      discount_id_number,
      discount_id_url,
      discount_amount_php,
      promo_free_slot,
      total_fee_php,
      gcash_ref_no,
      receipt_url,
      waiver_accepted,
      waiver_accepted_at,
      payment_confirmed_at,
      finisher_shirt_size,
      custom_item_selections,
      status
    ) values (
      p_event_id,
      v_rec.category_id,
      v_rec.shirt_size_id,
      v_code,
      v_group_id,
      trim(coalesce(v_item ->> 'full_name', '')),
      lower(trim(coalesce(v_item ->> 'email', ''))),
      trim(coalesce(v_item ->> 'phone', '')),
      coalesce(nullif(trim(v_item ->> 'gender'), ''), 'Prefer not to say'),
      (v_item ->> 'birthdate')::date,
      trim(coalesce(v_item ->> 'club_name', '')),
      trim(coalesce(v_item ->> 'emergency_contact_name', '')),
      trim(coalesce(v_item ->> 'emergency_contact_phone', '')),
      v_tier,
      v_rec.net_race_fee,
      v_event.admin_fee_php,
      v_ship_fee,
      v_claiming,
      v_shipping_addr,
      v_rec.disc_type,
      trim(coalesce(v_item ->> 'discount_id_number', '')),
      trim(coalesce(v_item ->> 'discount_id_url', '')),
      v_rec.disc_amt,
      v_rec.promo_free,
      v_total_fee,
      trim(p_gcash_ref_no),
      p_receipt_url,
      true,
      coalesce(p_waiver_accepted_at, now()),
      p_payment_confirmed_at,
      trim(coalesce(v_item ->> 'finisher_shirt_size', '')),
      coalesce(v_item -> 'custom_item_selections', '{}'::jsonb),
      'pending'
    )
    returning id into v_reg_id;

    v_results := v_results || jsonb_build_array(
      jsonb_build_object(
        'id', v_reg_id,
        'registration_code', v_code,
        'group_id', v_group_id,
        'event_slug', v_event.slug,
        'event_title', v_event.title,
        'event_date', v_event.event_date,
        'gun_start_note', v_event.gun_start_note,
        'venue', v_event.venue,
        'city', v_event.city,
        'organizer_name', v_event.organizer_name,
        'organizer_contact', v_event.organizer_contact,
        'category_name', v_cat.name,
        'distance_label', v_cat.distance_label,
        'shirt_size_code', v_shirt.size_code,
        'shirt_size_label', v_shirt.size_label,
        'bib_number', null,
        'full_name', trim(coalesce(v_item ->> 'full_name', '')),
        'email', lower(trim(coalesce(v_item ->> 'email', ''))),
        'phone', trim(coalesce(v_item ->> 'phone', '')),
        'pricing_tier', v_tier,
        'race_fee_php', v_rec.net_race_fee,
        'admin_fee_php', v_event.admin_fee_php,
        'organizer_absorbs_admin_fee', coalesce(v_event.organizer_absorbs_admin_fee, false),
        'shipping_fee_php', v_ship_fee,
        'claiming_method', v_claiming,
        'shipping_address', v_shipping_addr,
        'discount_type', v_rec.disc_type,
        'discount_id_number', trim(coalesce(v_item ->> 'discount_id_number', '')),
        'discount_amount_php', v_rec.disc_amt,
        'promo_free_slot', v_rec.promo_free,
        'total_fee_php', v_total_fee,
        'gcash_ref_no', trim(p_gcash_ref_no),
        'waiver_accepted_at', coalesce(p_waiver_accepted_at, now()),
        'status', 'pending',
        'rejection_reason', null,
        'kit_claimed', false,
        'kit_claimed_at', null,
        'created_at', now()
      )
    );
  end loop;

  return v_results;
end;
$$;

grant execute on function public.submit_group_registration(
  uuid, jsonb, text, text, text, text, boolean, timestamptz, timestamptz
) to anon, authenticated, service_role;

-- 3. Update lookup_race_pass to include organizer_absorbs_admin_fee (keeps RA 10173 masking intact)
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
          'organizer_absorbs_admin_fee', coalesce(e.organizer_absorbs_admin_fee, false),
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
