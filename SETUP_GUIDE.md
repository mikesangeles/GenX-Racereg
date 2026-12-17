# GenX-Racereg Free-Tier Setup Guide (Supabase + Vercel ₱0/month)

Follow these steps to connect **GenX-Racereg** to a live Supabase Free Tier project and deploy on Vercel.

## 1. Create Your Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new free-tier project (region: Singapore `ap-southeast-1` is fastest for Philippine runners).
2. Open **SQL Editor** in Supabase and run the schema migration:
   - File: `supabase/migrations/20261217000001_init_genx_racereg.sql` *(includes table/function grants)*
   - If you already ran an earlier version of `20261217000001`, also run `supabase/migrations/20261217000002_grants_fix.sql`.
3. (Optional) To preload sample Cavite & Metro Manila demo races into Supabase, run:
   - File: `supabase/seed.sql`

## 2. Create Your Super Admin Account (GEN-X RUNNING)

1. In Supabase Dashboard, go to **Authentication -> Users -> Add user -> Create new user**.
2. Enter your Super Admin email and password, and leave **Auto Confirm User** checked.
3. Open **SQL Editor** and promote your account to `super_admin`:

```sql
update public.profiles
set role = 'super_admin',
    full_name = 'GEN-X RUNNING Super Admin'
where email = 'your-super-admin-email@example.com';
```

## 3. Configure Environment Variables on Vercel

Import `mikesangeles/GenX-Racereg` into [vercel.com](https://vercel.com) and add these Environment Variables in **Project Settings -> Environment Variables**:

| Key | Where to find it | Required |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase -> Project Settings -> API -> Project URL | Yes (for Live mode) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase -> Project Settings -> API -> `anon` `public` key | Yes (for Live mode) |
| `NEXT_PUBLIC_SITE_URL` | Your production URL (e.g. `https://genx-racereg.vercel.app`) | Recommended |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase -> Project Settings -> API -> `service_role` secret key | Optional (enables 1-click Organizer login creation inside `/admin`) |

> **Security Reminder**: Never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_`. It is only read on the server inside `/api/admin/organizers`.

## 4. Concierge Onboarding Workflow (5 Minutes Per Race)

1. Sign in at `/admin` using your Super Admin email and password.
2. Click **New Event (5-Min Setup)** to configure the event details, slug (`/r/your-race-slug`), poster image, Organizer GCash account name/number/QR, `₱20` web admin fee, race categories, and singlet stock caps.
3. Go to **Organizer Logins**, enter the Race Organizer's name/email, generate a password, check their assigned race event, and click **Create organizer account**.
4. Copy the generated login message and send it along with the public `/r/your-race-slug` URL to the organizer.
5. After race day or cut-off, check **Billing & Events** in `/admin` and click **Copy Invoice** to send the clean `Approved Runners × ₱20` billing summary.

## 5. Optional: ₱0 Automated Confirmation Emails via Gmail SMTP

1. Turn on 2-Step Verification on your Google account, then create a 16-character App Password at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (app name: `GenX-Racereg`).
2. Add these server-only Environment Variables in Vercel (**Settings -> Environment Variables**):
   - `GMAIL_USER` = your Gmail address
   - `GMAIL_APP_PASSWORD` = the 16-character App Password
   - `EMAIL_FROM_NAME` = `GenX-Racereg by GEN-X RUNNING` (optional)
3. Redeploy in Vercel and check `/api/health` -> `"email_configured": true`. Runners will automatically receive emails on registration submit, approval (with Bib # & QR Race Pass link), and rejection (with organizer note).
