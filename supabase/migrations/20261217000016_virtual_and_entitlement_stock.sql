-- Finisher shirt stock caps + public-safe availability RPC for finisher shirts & custom apparel items

alter table public.events
  add column if not exists finisher_shirt_stock jsonb not null default '{}'::jsonb;

create or replace function public.get_extra_apparel_availability(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_finisher jsonb := '{}'::jsonb;
  v_custom jsonb := '{}'::jsonb;
  v_rec record;
  v_item_key text;
  v_opt_val text;
  v_existing jsonb;
begin
  -- Count used finisher shirt sizes across pending & approved registrations
  for v_rec in
    select finisher_shirt_size as size_code, count(*)::integer as used_count
    from public.registrations
    where event_id = p_event_id
      and status in ('pending', 'approved')
      and coalesce(trim(finisher_shirt_size), '') <> ''
    group by finisher_shirt_size
  loop
    v_finisher := jsonb_set(v_finisher, array[v_rec.size_code], to_jsonb(v_rec.used_count));
  end loop;

  -- Count used custom apparel item options across pending & approved registrations
  for v_rec in
    select kv.key as item_label, kv.value as opt_value, count(*)::integer as used_count
    from public.registrations r,
         jsonb_each_text(coalesce(r.custom_item_selections, '{}'::jsonb)) as kv
    where r.event_id = p_event_id
      and r.status in ('pending', 'approved')
      and coalesce(trim(kv.value), '') <> ''
    group by kv.key, kv.value
  loop
    v_item_key := v_rec.item_label;
    v_opt_val := v_rec.opt_value;
    v_existing := coalesce(v_custom -> v_item_key, '{}'::jsonb);
    v_existing := jsonb_set(v_existing, array[v_opt_val], to_jsonb(v_rec.used_count));
    v_custom := jsonb_set(v_custom, array[v_item_key], v_existing);
  end loop;

  return jsonb_build_object(
    'finisher_shirt', v_finisher,
    'custom_items', v_custom
  );
end;
$$;

grant execute on function public.get_extra_apparel_availability(uuid)
  to anon, authenticated, service_role;
