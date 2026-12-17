-- GenX-Racereg (by GEN-X RUNNING) Initial Supabase Schema, RLS, Public RPCs & Storage
-- Compatible with Supabase Free Tier PostgreSQL 15+

create extension if not exists pgcrypto;

-- 1. Timestamp trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Profiles (Super Admin & Race Organizers)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'organizer' check (role in ('super_admin', 'organizer')),
  created_at timestamptz not null default now()
);

-- 3. Events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  event_date timestamptz not null,
  gun_start_note text not null default '',
  venue text not null,
  city text not null default '',
  organizer_name text not null,
  organizer_contact text not null default '',
  poster_url text not null default '',
  gcash_account_name text not null default '',
  gcash_number text not null default '',
  gcash_qr_url text not null default '',
  admin_fee_php integer not null default 20 check (admin_fee_php >= 0),
  early_bird_until timestamptz,
  waiver_text text not null default '',
  status text not null default 'published' check (status in ('draft', 'published', 'closed')),
  platform_fee_paid_php integer not null default 0 check (platform_fee_paid_php >= 0),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at
before update on public.events
for each row execute function public.set_updated_at();

-- 4. Event Organizers mapping
create table if not exists public.event_organizers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

-- 5. Race Categories
create table if not exists public.race_categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  distance_label text not null,
  early_bird_fee_php integer not null check (early_bird_fee_php >= 0),
  regular_fee_php integer not null check (regular_fee_php >= 0),
  slot_cap integer not null check (slot_cap > 0),
  bib_prefix text not null default '',
  inclusions text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. Singlet / Shirt Sizes
create table if not exists public.shirt_sizes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  size_code text not null,
  size_label text not null,
  stock_cap integer not null check (stock_cap >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, size_code)
);

-- 7. Registrations
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  category_id uuid not null references public.race_categories(id) on delete restrict,
  shirt_size_id uuid not null references public.shirt_sizes(id) on delete restrict,
  registration_code text not null unique,
  bib_number text,
  full_name text not null,
  email text not null,
  phone text not null,
  gender text not null check (gender in ('Male', 'Female', 'Prefer not to say')),
  birthdate date not null,
  club_name text not null default '',
  emergency_contact_name text not null,
  emergency_contact_phone text not null,
  pricing_tier text not null check (pricing_tier in ('early_bird', 'regular')),
  race_fee_php integer not null check (race_fee_php >= 0),
  admin_fee_php integer not null check (admin_fee_php >= 0),
  total_fee_php integer not null check (total_fee_php >= 0),
  gcash_ref_no text not null,
  receipt_url text not null default '',
  waiver_accepted boolean not null check (waiver_accepted = true),
  waiver_accepted_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  approved_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  kit_claimed boolean not null default false,
  kit_claimed_at timestamptz,
  kit_claimed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_registrations_updated_at on public.registrations;
create trigger trg_registrations_updated_at
before update on public.registrations
for each row execute function public.set_updated_at();

-- 8. Indexes
create index if not exists idx_registrations_event_status
  on public.registrations (event_id, status);

create index if not exists idx_registrations_code
  on public.registrations (registration_code);

create index if not exists idx_registrations_event_gcash_ref
  on public.registrations (event_id, lower(gcash_ref_no));

create index if not exists idx_registrations_lower_email
  on public.registrations (lower(email));

create index if not exists idx_race_categories_event_sort
  on public.race_categories (event_id, sort_order);

create index if not exists idx_shirt_sizes_event_sort
  on public.shirt_sizes (event_id, sort_order);

-- 9. Auth signup trigger to create profile row automatically
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(
      case
        when (new.raw_user_meta_data ->> 'role') in ('super_admin', 'organizer')
        then (new.raw_user_meta_data ->> 'role')
        else 'organizer'
      end,
      'organizer'
    )
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when excluded.full_name <> '' then excluded.full_name
          else public.profiles.full_name
        end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- 10. Security helper functions (SECURITY DEFINER)
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'super_admin'
  );
$$;

create or replace function public.can_manage_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1
      from public.event_organizers eo
      where eo.event_id = p_event_id
        and eo.user_id = auth.uid()
    );
$$;

-- 11. Public-Safe RPC: Live category slot & shirt-size stock availability
create or replace function public.get_event_availability(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_categories jsonb;
  v_shirts jsonb;
begin
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'used_slots', coalesce(u.used_count, 0),
        'remaining_slots', greatest(0, c.slot_cap - coalesce(u.used_count, 0))
      )
      order by c.sort_order, c.created_at
    ),
    '[]'::jsonb
  )
  into v_categories
  from public.race_categories c
  left join (
    select category_id, count(*)::integer as used_count
    from public.registrations
    where event_id = p_event_id
      and status in ('pending', 'approved')
    group by category_id
  ) u on u.category_id = c.id
  where c.event_id = p_event_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'used_stock', coalesce(u.used_count, 0),
        'remaining_stock', greatest(0, s.stock_cap - coalesce(u.used_count, 0))
      )
      order by s.sort_order, s.created_at
    ),
    '[]'::jsonb
  )
  into v_shirts
  from public.shirt_sizes s
  left join (
    select shirt_size_id, count(*)::integer as used_count
    from public.registrations
    where event_id = p_event_id
      and status in ('pending', 'approved')
    group by shirt_size_id
  ) u on u.shirt_size_id = s.id
  where s.event_id = p_event_id;

  return jsonb_build_object(
    'categories', v_categories,
    'shirt_sizes', v_shirts
  );
end;
$$;

-- 12. Public-Safe RPC: Atomic race registration with server-side fee calculation & stock locking
create or replace function public.submit_race_registration(
  p_event_id uuid,
  p_category_id uuid,
  p_shirt_size_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_gender text,
  p_birthdate date,
  p_club_name text default '',
  p_emergency_contact_name text default '',
  p_emergency_contact_phone text default '',
  p_gcash_ref_no text default '',
  p_receipt_url text default '',
  p_waiver_accepted boolean default false,
  p_waiver_accepted_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_cat public.race_categories%rowtype;
  v_shirt public.shirt_sizes%rowtype;
  v_cat_used integer;
  v_shirt_used integer;
  v_tier text;
  v_race_fee integer;
  v_admin_fee integer;
  v_total_fee integer;
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_reg public.registrations%rowtype;
  i integer;
  v_attempt integer := 0;
begin
  if coalesce(p_waiver_accepted, false) is false then
    raise exception 'Digital waiver acceptance is required before registering.';
  end if;

  if length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Runner full name is required.';
  end if;

  if length(trim(coalesce(p_email, ''))) < 5 then
    raise exception 'Valid email address is required.';
  end if;

  if length(trim(coalesce(p_phone, ''))) < 7 then
    raise exception 'Valid mobile number is required.';
  end if;

  if length(trim(coalesce(p_gcash_ref_no, ''))) < 4 then
    raise exception 'GCash reference number is required.';
  end if;

  select * into v_event
  from public.events
  where id = p_event_id;

  if not found then
    raise exception 'Race event not found.';
  end if;

  if v_event.status <> 'published' then
    raise exception 'Registration for this event is currently closed.';
  end if;

  -- Lock category and shirt size rows to prevent race-condition overselling
  select * into v_cat
  from public.race_categories
  where id = p_category_id and event_id = p_event_id
  for update;

  if not found then
    raise exception 'Selected race category is invalid for this event.';
  end if;

  select * into v_shirt
  from public.shirt_sizes
  where id = p_shirt_size_id and event_id = p_event_id
  for update;

  if not found then
    raise exception 'Selected singlet size is invalid for this event.';
  end if;

  select count(*)::integer into v_cat_used
  from public.registrations
  where category_id = p_category_id
    and status in ('pending', 'approved');

  if v_cat_used >= v_cat.slot_cap then
    raise exception 'Selected race distance category is already sold out.';
  end if;

  select count(*)::integer into v_shirt_used
  from public.registrations
  where shirt_size_id = p_shirt_size_id
    and status in ('pending', 'approved');

  if v_shirt_used >= v_shirt.stock_cap then
    raise exception 'Selected singlet size (%) is already sold out.', v_shirt.size_code;
  end if;

  if v_event.early_bird_until is not null and now() <= v_event.early_bird_until then
    v_tier := 'early_bird';
    v_race_fee := v_cat.early_bird_fee_php;
  else
    v_tier := 'regular';
    v_race_fee := v_cat.regular_fee_php;
  end if;

  v_admin_fee := v_event.admin_fee_php;
  v_total_fee := v_race_fee + v_admin_fee;

  loop
    v_attempt := v_attempt + 1;
    v_code := 'GENX-';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    end loop;
    exit when not exists (
      select 1 from public.registrations where registration_code = v_code
    );
    if v_attempt > 25 then
      raise exception 'Could not allocate unique registration code. Please try again.';
    end if;
  end loop;

  insert into public.registrations (
    event_id,
    category_id,
    shirt_size_id,
    registration_code,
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
    total_fee_php,
    gcash_ref_no,
    receipt_url,
    waiver_accepted,
    waiver_accepted_at,
    status
  ) values (
    p_event_id,
    p_category_id,
    p_shirt_size_id,
    v_code,
    trim(p_full_name),
    trim(p_email),
    trim(p_phone),
    p_gender,
    p_birthdate,
    trim(coalesce(p_club_name, '')),
    trim(p_emergency_contact_name),
    trim(p_emergency_contact_phone),
    v_tier,
    v_race_fee,
    v_admin_fee,
    v_total_fee,
    trim(p_gcash_ref_no),
    trim(coalesce(p_receipt_url, '')),
    true,
    coalesce(p_waiver_accepted_at, now()),
    'pending'
  )
  returning * into v_reg;

  return jsonb_build_object(
    'id', v_reg.id,
    'registration_code', v_reg.registration_code,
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
    'bib_number', v_reg.bib_number,
    'full_name', v_reg.full_name,
    'email', v_reg.email,
    'phone', v_reg.phone,
    'pricing_tier', v_reg.pricing_tier,
    'race_fee_php', v_reg.race_fee_php,
    'admin_fee_php', v_reg.admin_fee_php,
    'total_fee_php', v_reg.total_fee_php,
    'gcash_ref_no', v_reg.gcash_ref_no,
    'waiver_accepted_at', v_reg.waiver_accepted_at,
    'status', v_reg.status,
    'rejection_reason', v_reg.rejection_reason,
    'kit_claimed', v_reg.kit_claimed,
    'kit_claimed_at', v_reg.kit_claimed_at,
    'created_at', v_reg.created_at
  );
end;
$$;

-- 13. Public-Safe RPC: Runner QR Race Pass Lookup (no runner login required)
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
      jsonb_build_object(
        'id', r.id,
        'registration_code', r.registration_code,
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
        'total_fee_php', r.total_fee_php,
        'gcash_ref_no', r.gcash_ref_no,
        'waiver_accepted_at', r.waiver_accepted_at,
        'status', r.status,
        'rejection_reason', r.rejection_reason,
        'kit_claimed', r.kit_claimed,
        'kit_claimed_at', r.kit_claimed_at,
        'created_at', r.created_at
      )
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
      or lower(r.email) = lower(v_q)
      or upper(r.gcash_ref_no) = upper(v_q)
      or (length(v_digits) >= 7 and regexp_replace(r.phone, '\D', '', 'g') = v_digits)
    );

  return v_results;
end;
$$;

grant execute on function public.get_event_availability(uuid) to anon, authenticated;
grant execute on function public.submit_race_registration(
  uuid, uuid, uuid, text, text, text, text, date, text, text, text, text, text, boolean, timestamptz
) to anon, authenticated;
grant execute on function public.lookup_race_pass(text, text) to anon, authenticated;

-- 14. Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_organizers enable row level security;
alter table public.race_categories enable row level security;
alter table public.shirt_sizes enable row level security;
alter table public.registrations enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_super_admin());

drop policy if exists "profiles_manage_super_admin" on public.profiles;
create policy "profiles_manage_super_admin"
  on public.profiles for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Events policies
drop policy if exists "events_public_read_published" on public.events;
create policy "events_public_read_published"
  on public.events for select
  to anon, authenticated
  using (status = 'published' or public.can_manage_event(id));

drop policy if exists "events_manage_super_admin" on public.events;
create policy "events_manage_super_admin"
  on public.events for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Event Organizers policies
drop policy if exists "event_organizers_read_own_or_admin" on public.event_organizers;
create policy "event_organizers_read_own_or_admin"
  on public.event_organizers for select
  to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists "event_organizers_manage_super_admin" on public.event_organizers;
create policy "event_organizers_manage_super_admin"
  on public.event_organizers for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Race Categories policies
drop policy if exists "categories_public_read" on public.race_categories;
create policy "categories_public_read"
  on public.race_categories for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and (e.status = 'published' or public.can_manage_event(e.id))
    )
  );

drop policy if exists "categories_manage_super_admin" on public.race_categories;
create policy "categories_manage_super_admin"
  on public.race_categories for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Shirt Sizes policies
drop policy if exists "shirts_public_read" on public.shirt_sizes;
create policy "shirts_public_read"
  on public.shirt_sizes for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and (e.status = 'published' or public.can_manage_event(e.id))
    )
  );

drop policy if exists "shirts_manage_super_admin" on public.shirt_sizes;
create policy "shirts_manage_super_admin"
  on public.shirt_sizes for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Registrations policies (no public direct SELECT; public reads use RPCs)
drop policy if exists "registrations_manage_event_staff" on public.registrations;
create policy "registrations_manage_event_staff"
  on public.registrations for select
  to authenticated
  using (public.can_manage_event(event_id));

drop policy if exists "registrations_update_event_staff" on public.registrations;
create policy "registrations_update_event_staff"
  on public.registrations for update
  to authenticated
  using (public.can_manage_event(event_id))
  with check (public.can_manage_event(event_id));

drop policy if exists "registrations_delete_super_admin" on public.registrations;
create policy "registrations_delete_super_admin"
  on public.registrations for delete
  to authenticated
  using (public.is_super_admin());

-- 15. Storage Buckets & Policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-assets',
  'event-assets',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'race-receipts',
  'race-receipts',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "event_assets_public_read" on storage.objects;
create policy "event_assets_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'event-assets');

drop policy if exists "event_assets_admin_write" on storage.objects;
create policy "event_assets_admin_write"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-assets' and public.is_super_admin());

drop policy if exists "event_assets_admin_update" on storage.objects;
create policy "event_assets_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'event-assets' and public.is_super_admin());

drop policy if exists "race_receipts_public_upload" on storage.objects;
create policy "race_receipts_public_upload"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'race-receipts'
    and name like 'receipts/%'
  );

drop policy if exists "race_receipts_read" on storage.objects;
create policy "race_receipts_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'race-receipts');

-- 16. Explicit PostgreSQL Data API grants (required on Supabase projects created Oct 2026+)
grant usage on schema public to anon, authenticated, service_role;

grant execute on function public.is_super_admin() to anon, authenticated, service_role;
grant execute on function public.can_manage_event(uuid) to anon, authenticated, service_role;

grant select on
  public.events,
  public.race_categories,
  public.shirt_sizes
to anon;

grant select, insert, update, delete on
  public.profiles,
  public.events,
  public.event_organizers,
  public.race_categories,
  public.shirt_sizes,
  public.registrations
to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

