-- Update default admin_fee_php to 30 for new events and add referral partner commission tracking

alter table public.events
  alter column admin_fee_php set default 30;

alter table public.events
  add column if not exists referral_partner_name text not null default '',
  add column if not exists referral_commission_php numeric(10, 2) not null default 0;
