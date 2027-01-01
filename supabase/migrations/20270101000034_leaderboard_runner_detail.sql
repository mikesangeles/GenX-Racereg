-- Additive update to public-safe Virtual Leaderboard RPC.
-- Adds bib_number (NOT registration_code) so tapping a runner row can fetch
-- strictly allow-listed public detail (date-only approved runs & active badges).
-- Zero email, phone, address, birthdate, shirt size, registration_code, payment, or waitlist fields.
create or replace function public.get_virtual_leaderboard(p_event_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with log_stats as (
    select
      l.registration_id,
      count(distinct l.run_date)::integer as active_days,
      max(coalesce(l.reviewed_at, l.created_at)) as reached_km_at
    from public.virtual_run_logs l
    join public.events e on e.id = l.event_id
    where e.slug = p_event_slug
      and e.event_type = 'virtual'
      and l.status = 'approved'
    group by l.registration_id
  ),
  ranked as (
    select
      r.id,
      r.bib_number,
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
      case
        when lower(trim(coalesce(r.gender, ''))) = 'male' then 'Male'
        when lower(trim(coalesce(r.gender, ''))) = 'female' then 'Female'
        else null
      end as gender,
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
      coalesce(ls.active_days, 0) as active_days,
      ls.reached_km_at,
      r.created_at
    from public.registrations r
    join public.events e on e.id = r.event_id
    join public.race_categories c on c.id = r.category_id
    left join log_stats ls on ls.registration_id = r.id
    where e.slug = p_event_slug
      and e.event_type = 'virtual'
      and r.status = 'approved'
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'rank', row_num,
        'bib_number', bib_number,
        'display_name', display_name,
        'club_name', club_name,
        'gender', gender,
        'category_name', category_name,
        'distance_label', distance_label,
        'target_km', target_km,
        'verified_km', verified_km,
        'progress_pct', least(100, round((verified_km / target_km) * 100, 1)),
        'finisher_verified', finisher_verified,
        'active_days', active_days,
        'reached_km_at', reached_km_at
      )
      order by row_num asc
    ),
    '[]'::jsonb
  )
  from (
    select
      *,
      row_number() over (
        order by verified_km desc, reached_km_at asc nulls last, created_at asc
      ) as row_num
    from ranked
  ) t;
$$;

grant execute on function public.get_virtual_leaderboard(text) to anon, authenticated, service_role;
