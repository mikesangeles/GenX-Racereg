-- Additive update to public-safe Virtual Leaderboard RPC.
-- Adds ONLY two summary integers per runner:
--   - approved_run_count: total count of approved runs for this event
--   - current_streak: consecutive distinct run_date days with >= 1 approved run
--     ending today or yesterday in Asia/Manila (PHT)
-- Does NOT expose raw virtual_run_logs, individual run dates, timestamps,
-- proof URLs, rejected logs, rejection reasons, GPS maps, or activity links.
-- Does NOT alter RLS policies on virtual_run_logs.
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
      count(*)::integer as approved_run_count,
      count(distinct l.run_date)::integer as active_days,
      max(coalesce(l.reviewed_at, l.created_at)) as reached_km_at
    from public.virtual_run_logs l
    join public.events e on e.id = l.event_id
    where e.slug = p_event_slug
      and e.event_type = 'virtual'
      and l.status = 'approved'
    group by l.registration_id
  ),
  approved_dates as (
    select distinct
      l.registration_id,
      l.run_date::date as run_date
    from public.virtual_run_logs l
    join public.events e on e.id = l.event_id
    where e.slug = p_event_slug
      and e.event_type = 'virtual'
      and l.status = 'approved'
      and l.run_date is not null
  ),
  streak_groups as (
    select
      ad.registration_id,
      ad.run_date,
      ad.run_date - (row_number() over (partition by ad.registration_id order by ad.run_date))::integer as grp
    from approved_dates ad
  ),
  streak_lengths as (
    select
      registration_id,
      grp,
      max(run_date) as end_date,
      count(*)::integer as streak_len
    from streak_groups
    group by registration_id, grp
  ),
  current_streaks as (
    select distinct on (sl.registration_id)
      sl.registration_id,
      case
        when sl.end_date >= ((now() at time zone 'Asia/Manila')::date - 1)
          then sl.streak_len
        else 0
      end as current_streak
    from streak_lengths sl
    order by sl.registration_id, sl.end_date desc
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
      coalesce(ls.approved_run_count, 0) as approved_run_count,
      coalesce(cs.current_streak, 0) as current_streak,
      ls.reached_km_at,
      r.created_at
    from public.registrations r
    join public.events e on e.id = r.event_id
    join public.race_categories c on c.id = r.category_id
    left join log_stats ls on ls.registration_id = r.id
    left join current_streaks cs on cs.registration_id = r.id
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
        'approved_run_count', approved_run_count,
        'current_streak', current_streak,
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
