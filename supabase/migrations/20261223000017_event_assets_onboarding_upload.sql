-- =========================================================================
-- PRE-DEPLOY MIGRATION (Run BEFORE deploying the frontend PR)
-- =========================================================================
-- Allows anonymous/authenticated onboarding form submissions to upload
-- public event assets (posters, GCash QR codes, entitlement images)
-- into the public `event-assets` bucket under `onboarding/...` so new
-- /onboard uploads succeed immediately when the frontend switches over.
--
-- Organizer Valid IDs stay in the private `race-receipts` bucket under
-- `receipts/onboarding/ids/...`.

drop policy if exists "event_assets_onboarding_upload" on storage.objects;
create policy "event_assets_onboarding_upload"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'event-assets'
    and (
      name like 'onboarding/posters/%'
      or name like 'onboarding/gcash-qr/%'
      or name like 'onboarding/entitlements/%'
    )
  );
