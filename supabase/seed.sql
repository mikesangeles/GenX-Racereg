-- Optional sample seed data for GenX-Racereg (Cavite & Metro Manila runs)
-- Safe to run once after 20261217000001_init_genx_racereg.sql

do $$
declare
  v_tagaytay_id uuid := '11111111-1111-4111-8111-111111111101';
  v_manila_id uuid := '22222222-2222-4222-8222-222222222202';
begin
  insert into public.events (
    id,
    slug,
    title,
    subtitle,
    description,
    event_date,
    gun_start_note,
    venue,
    city,
    organizer_name,
    organizer_contact,
    poster_url,
    gcash_account_name,
    gcash_number,
    admin_fee_php,
    early_bird_until,
    waiver_text,
    status
  ) values (
    v_tagaytay_id,
    'tagaytay-ridge-sunrise-run',
    'Tagaytay Ridge Sunrise Run 2026',
    'Cool pine-ridge charity fun run overlooking Taal Lake',
    'Join Cavite and South Luzon runners along Tagaytay Ridge for a crisp morning charity fun run supporting local youth athletics. Finisher medals, race bib, event singlet, and hydration stations included.',
    now() + interval '42 days',
    'Assembly 4:30 AM, Gun Start 5:15 AM (21K) / 5:45 AM (10K) / 6:00 AM (5K & 3K)',
    'Tagaytay Picnic Grove Ridge Boulevard',
    'Tagaytay City, Cavite',
    'Cavite Road Runners Collective',
    'fb.com/RunStrumVlog · 0917 842 5190',
    '/images/event-tagaytay-sunrise.jpg',
    'Juan Dela Cruz',
    '0917 842 5190',
    20,
    now() + interval '18 days',
    'I hereby waive and release the event organizers, GEN-X RUNNING, sponsors, marshals, and local government partners from any liability for injury, illness, or property loss arising from my participation in Tagaytay Ridge Sunrise Run 2026. I confirm I am physically fit to complete my chosen distance and consent to processing of my registration details under RA 10173 (Philippine Data Privacy Act).',
    'published'
  )
  on conflict (slug) do nothing;

  insert into public.race_categories (
    event_id, name, distance_label, early_bird_fee_php, regular_fee_php, slot_cap, bib_prefix, inclusions, sort_order
  )
  select v_tagaytay_id, v.name, v.distance_label, v.eb, v.reg, v.cap, v.prefix, v.inc, v.ord
  from (
    values
      ('3K Family Fun Run', '3K', 550, 650, 120, '3K', 'Event Singlet, Race Bib, Finisher Medal, Hydration', 1),
      ('5K Ridge Breeze', '5K', 750, 850, 200, '5K', 'Event Singlet, Race Bib, Finisher Medal, Loot Bag', 2),
      ('10K Taal Horizon', '10K', 950, 1100, 150, '10K', 'Event Singlet, Race Bib, Finisher Medal, Finisher Shirt', 3),
      ('21K Cavite Ridge Half', '21K', 1350, 1550, 80, '21K', 'Event Singlet, Race Bib, Finisher Medal, Finisher Shirt, Breakfast', 4)
  ) as v(name, distance_label, eb, reg, cap, prefix, inc, ord)
  where not exists (
    select 1 from public.race_categories c where c.event_id = v_tagaytay_id
  );

  insert into public.shirt_sizes (event_id, size_code, size_label, stock_cap, sort_order)
  select v_tagaytay_id, s.code, s.label, s.cap, s.ord
  from (
    values
      ('XS', 'Extra Small (36" chest)', 35, 1),
      ('S', 'Small (38" chest)', 85, 2),
      ('M', 'Medium (40" chest)', 150, 3),
      ('L', 'Large (42" chest)', 130, 4),
      ('XL', 'Extra Large (44" chest)', 70, 5),
      ('2XL', '2XL (46" chest)', 25, 6)
  ) as s(code, label, cap, ord)
  on conflict (event_id, size_code) do nothing;

  insert into public.events (
    id,
    slug,
    title,
    subtitle,
    description,
    event_date,
    gun_start_note,
    venue,
    city,
    organizer_name,
    organizer_contact,
    poster_url,
    gcash_account_name,
    gcash_number,
    admin_fee_php,
    early_bird_until,
    waiver_text,
    status
  ) values (
    v_manila_id,
    'manila-bay-twilight-5k',
    'GEN-X Manila Bay Twilight 5K & 10K',
    'Sunset coastal shakeout run with community pacer squads',
    'Beat the midday heat with a breezy sunset community run along Roxas Boulevard and SM By The Bay. Fast flat out-and-back course ideal for Cavite, Manila, and South Luzon running clubs.',
    now() + interval '26 days',
    'Assembly 4:45 PM, Gun Start 5:30 PM (10K) / 5:45 PM (5K)',
    'SM By The Bay Sunset Grounds',
    'Pasay City, Metro Manila',
    'GEN-X RUNNING Crew',
    'fb.com/RunStrumVlog · 0918 552 1044',
    '/images/event-manila-twilight.jpg',
    'Mike Angeles',
    '0918 552 1044',
    20,
    now() + interval '10 days',
    'I understand running carries physical risks and voluntarily assume responsibility for my safety during GEN-X Manila Bay Twilight 5K & 10K. I release the organizers, GEN-X RUNNING, pacers, and venue partners from liability and consent to event data processing under RA 10173.',
    'published'
  )
  on conflict (slug) do nothing;

  insert into public.race_categories (
    event_id, name, distance_label, early_bird_fee_php, regular_fee_php, slot_cap, bib_prefix, inclusions, sort_order
  )
  select v_manila_id, v.name, v.distance_label, v.eb, v.reg, v.cap, v.prefix, v.inc, v.ord
  from (
    values
      ('5K Sunset Shakeout', '5K', 650, 750, 180, '5K', 'Dri-Fit Singlet, Race Bib, Finisher Medal, Cold Towel', 1),
      ('10K Bayfront Tempo', '10K', 850, 990, 140, '10K', 'Dri-Fit Singlet, Race Bib, Finisher Medal, Cold Towel', 2)
  ) as v(name, distance_label, eb, reg, cap, prefix, inc, ord)
  where not exists (
    select 1 from public.race_categories c where c.event_id = v_manila_id
  );

  insert into public.shirt_sizes (event_id, size_code, size_label, stock_cap, sort_order)
  select v_manila_id, s.code, s.label, s.cap, s.ord
  from (
    values
      ('XS', 'Extra Small (36" chest)', 30, 1),
      ('S', 'Small (38" chest)', 80, 2),
      ('M', 'Medium (40" chest)', 110, 3),
      ('L', 'Large (42" chest)', 90, 4),
      ('XL', 'Extra Large (44" chest)', 45, 5)
  ) as s(code, label, cap, ord)
  on conflict (event_id, size_code) do nothing;
end $$;
