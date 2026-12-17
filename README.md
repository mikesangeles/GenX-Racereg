# GenX-Racereg

Mobile-first Philippine fun run registration platform built for community race organizers and **GEN-X RUNNING** ([fb.com/RunStrumVlog](https://fb.com/RunStrumVlog)), running on Next.js 15.5+, React 19.2+, TypeScript, Tailwind CSS, Supabase Free Tier, and Vercel Free Tier (`₱0/month`).

## Core Capabilities

- **Concierge MVP Event Pages (`/r/[slug]`)**: Branded mobile-first race pages created in 5 minutes from the Super Admin dashboard.
- **Zero-Gateway-Fee Direct GCash**: Runners scan or copy the race organizer's own GCash QR and mobile number, pay directly, and upload their GCash Ref # + compressed receipt screenshot.
- **Configurable Web Admin Fee & Billing Ledger**: `₱0` upfront setup for organizers; configurable `₱20` web admin fee per approved runner added transparently to the checkout total and tracked as `Approved Runners × ₱20 = Web Admin Fee Due` with 1-click Messenger invoice copying.
- **Live Slot & Singlet Stock Caps**: Race distance categories (with early-bird vs regular cutoffs) and singlet sizes (`XS` through `2XL`) automatically lock and show `Sold out` when full.
- **Timestamped Digital Waiver**: Required liability waiver and RA 10173 Data Privacy consent recording exact acceptance timestamps.
- **No-Login Instant QR Race Pass (`/pass` & `/r/[slug]/pass/[code]`)**: Runners look up approval status, bib assignments, and claiming QR codes using their `GENX-` code, email, mobile number, or GCash Ref #.
- **Two-Tier Portal (`/admin`)**:
  - **Super Admin (GEN-X RUNNING)**: Create/edit events, categories, shirt-size caps, organizer logins, and track platform-wide billing.
  - **Race Organizer Dashboard**: Inspect uploaded GCash receipts, spot duplicate GCash Ref # alerts, 1-click Approve (with auto bib suggestion) or Reject, Phone Camera QR Scanner for Race-Kit Claiming (`Kit Claimed ✓`), and 1-Click CSV Export.
- **Zero-Config Demo Mode Fallback**: When `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are unset, the entire app runs out of the box with `localStorage` persistence, Cavite and Metro Manila sample events, synthetic GCash receipts, and an instant Super Admin / Organizer switcher.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Without `.env.local`, GenX-Racereg boots directly in **Demo Mode**.

To verify types and production bundle:

```bash
npm run typecheck
npm run build
```

See [SETUP_GUIDE.md](./SETUP_GUIDE.md) for the complete Supabase + Vercel `₱0/month` deployment walkthrough.
