-- Additive migration for virtual run submission integrity audit trail.
-- Safe to run anytime; existing rows remain null and API handles missing column gracefully.
ALTER TABLE public.virtual_run_logs
  ADD COLUMN IF NOT EXISTS integrity_accepted_at timestamptz NULL;
