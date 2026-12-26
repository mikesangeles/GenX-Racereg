"use client";

import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Sparkles,
  Upload,
  X
} from "lucide-react";
import { useState } from "react";
import { EventQrCard } from "@/components/EventQrCard";
import { uploadEventAsset, upsertEventWithConfig } from "@/lib/data-service";
import { slugify } from "@/lib/format";
import type {
  EventStatus,
  EventType,
  EventWithConfig,
  UpsertCategoryInput
} from "@/lib/types";
import { buildDefaultWaiver } from "@/lib/waiver";

interface QuickPitchDemoCardProps {
  onCreated: () => Promise<void> | void;
}

const VIRTUAL_DEMO_CATEGORIES: UpsertCategoryInput[] = [
  {
    name: "5K Digital Only",
    distance_label: "5K",
    early_bird_fee_php: 0,
    regular_fee_php: 0,
    slot_cap: 500,
    bib_prefix: "V5K",
    inclusions:
      "Digital E-Bib, Live Leaderboard, Digital Finisher Badge, Downloadable E-Certificate",
    sort_order: 1
  },
  {
    name: "25K Finisher Medal",
    distance_label: "25K",
    early_bird_fee_php: 595,
    regular_fee_php: 595,
    slot_cap: 300,
    bib_prefix: "V25K",
    inclusions:
      "Digital E-Bib, Live Leaderboard, E-Certificate, Physical Finisher Medal (shipped)",
    sort_order: 2
  },
  {
    name: "50K Medal + Finisher Shirt",
    distance_label: "50K",
    early_bird_fee_php: 1095,
    regular_fee_php: 1095,
    slot_cap: 300,
    bib_prefix: "V50K",
    inclusions:
      "Digital E-Bib, Live Leaderboard, E-Certificate, Physical Finisher Medal, Finisher Shirt (shipped)",
    sort_order: 3
  },
  {
    name: "100K Medal + Finisher Shirt",
    distance_label: "100K",
    early_bird_fee_php: 1095,
    regular_fee_php: 1095,
    slot_cap: 300,
    bib_prefix: "V100K",
    inclusions:
      "Digital E-Bib, Live Leaderboard, E-Certificate, Physical Finisher Medal, Finisher Shirt (shipped)",
    sort_order: 4
  }
];

const PRESETS: Record<
  "short" | "half",
  { label: string; poster: string; categories: UpsertCategoryInput[] }
> = {
  short: {
    label: "3K / 5K / 10K",
    poster: "/images/event-tagaytay-sunrise.jpg",
    categories: [
      {
        name: "3K Fun Run",
        distance_label: "3K",
        early_bird_fee_php: 450,
        regular_fee_php: 550,
        slot_cap: 150,
        bib_prefix: "3K-",
        inclusions: "Event Singlet, Finisher Medal, Hydration & E-Certificate",
        sort_order: 1
      },
      {
        name: "5K Challenge",
        distance_label: "5K",
        early_bird_fee_php: 600,
        regular_fee_php: 750,
        slot_cap: 200,
        bib_prefix: "5K-",
        inclusions: "Event Singlet, Finisher Medal, Bib & Post-Race Snack",
        sort_order: 2
      },
      {
        name: "10K Competitive",
        distance_label: "10K",
        early_bird_fee_php: 850,
        regular_fee_php: 999,
        slot_cap: 150,
        bib_prefix: "10K-",
        inclusions: "Event Singlet, Finisher Shirt, Medal & Timing Results",
        sort_order: 3
      }
    ]
  },
  half: {
    label: "5K / 10K / 21K",
    poster: "/images/event-manila-twilight.jpg",
    categories: [
      {
        name: "5K Run",
        distance_label: "5K",
        early_bird_fee_php: 650,
        regular_fee_php: 800,
        slot_cap: 200,
        bib_prefix: "5K-",
        inclusions: "Event Singlet, Finisher Medal, Hydration & E-Certificate",
        sort_order: 1
      },
      {
        name: "10K Run",
        distance_label: "10K",
        early_bird_fee_php: 900,
        regular_fee_php: 1100,
        slot_cap: 200,
        bib_prefix: "10K-",
        inclusions: "Event Singlet, Finisher Shirt, Medal & Timing Results",
        sort_order: 2
      },
      {
        name: "21K Half Marathon",
        distance_label: "21K",
        early_bird_fee_php: 1400,
        regular_fee_php: 1650,
        slot_cap: 150,
        bib_prefix: "21K-",
        inclusions: "Singlet, Finisher Shirt, Heavy Medal, Loot Bag & Timing",
        sort_order: 3
      }
    ]
  }
};

function buildMessengerPitch(eventTitle: string | null, demoUrl: string | null): string {
  const intro =
    eventTitle && demoUrl
      ? `Hi! I made a quick sample registration page for ${eventTitle} so you can see how GenX-Racereg looks for your runners:\n\n${demoUrl}`
      : `Hi! Congrats on your upcoming fun run! We built GenX-Racereg (https://reg.genxrunning.com) specifically for Philippine fun runs to replace messy Google Forms and manual GCash tracking.`;

  return `${intro}

💰 Simple Pricing:
• ₱0 upfront setup
• 0% payment gateway fee (Direct GCash straight to your account!)
• Only ₱30 per approved runner (pending/rejected entries are free)

✅ Payments & Registration:
• Live slot & singlet-size stock caps (no overselling)
• Auto early-bird & regular pricing
• Group / Barkada 10+1 promo
• Senior / PWD / Student discounts (with ID upload)
• Race-kit shipping option & fee calculator
• Receipt inspector + duplicate GCash Ref # alerts
• Timestamped payment-accuracy confirmation & digital waiver (RA 8792)

📣 Built-In Marketing (Runners Bringing Runners):
• Event-branded "I'm Running!" photo card (1:1 Feed & 9:16 Story) that auto-matches your poster colors
• Clubs & Barkada invite links + live club leaderboard
• Pace & Split Calculator right on your event page
• FREE Onboarding Bonus: custom Event Poster with QR code + 15s video teaser

🏁 Race-Day Tools (No Expensive Chips Needed):
• Dedicated /scan Crew PIN kit scanner (no full login for volunteers)
• Live kit-claiming progress bar by singlet size
• Server-synced Finish-Line QR Timer per distance (10K / 5K / 3K)
• Official results page, CSV upload & shareable Finisher Cards
• Event Photos section with photographer logo credit

🛡️ Peace of Mind:
• Draft Review Safeguard (approve prices & details before going live)
• Branded email notifications (noreply@genxrunning.com)
• 1-click Messenger/SMS reminder templates
• Built-in Refund Policy, Terms & Privacy Notice (RA 10173)

Let me know if you'd like us to launch your real registration page!
— GEN-X RUNNING | https://genxrunning.com | hello@genxrunning.com | https://www.facebook.com/GenXRunning/`;
}

function buildEmailPitch(eventTitle: string | null, demoUrl: string | null): string {
  const subjectName = eventTitle || "Your Upcoming Fun Run";
  const intro =
    eventTitle && demoUrl
      ? `I put together a quick live sample registration page for ${eventTitle} so you can preview how GenX-Racereg looks and works for your runners:\n\nPreview Link: ${demoUrl}`
      : `Congratulations on organizing ${subjectName}! I'd like to introduce GenX-Racereg (https://reg.genxrunning.com) — a mobile-first race registration and race-day platform built specifically for Philippine fun runs.`;

  return `Subject: ${subjectName} — Branded Online Registration (₱0 Setup, 0% GCash Fee)

Hi Team,

${intro}

Why organizers switch from Google Forms & manual Messenger registration:

1. PAYMENTS & PRICING CONTROL
- Direct GCash (0% gateway fee): Registration fees go straight to your own GCash account — zero waiting for payouts.
- Live slot & singlet-size stock limits: Sizes auto-lock when full so you never oversell.
- Automatic early-bird & regular pricing transitions.
- Built-in Barkada 10+1 promos, Senior/PWD/Student discounts (with ID upload), and optional race-kit shipping.
- GCash receipt inspector with duplicate Ref # alerts and timestamped payment-accuracy confirmation.

2. BUILT-IN VIRAL MARKETING
- Event-branded "I'm Running!" photo card generator (1:1 Feed Post & 9:16 Story/Reel) that automatically matches your event poster colors.
- Clubs & Barkada invite links (/r/your-race?club=TeamName) with a live group leaderboard.
- Collapsible Pace & Split Calculator right on your registration page.
- Free Onboarding Bonus: Custom Event Poster (with embedded QR code) + 15-second video teaser.
- Shareable Finisher Cards and an Event Photos section with photographer logo credits.

3. RACE-DAY OPERATIONS
- Dedicated /scan Crew PIN Kit Scanner: Share a simple link and PIN with booth volunteers (read-only lookup + mark kit claimed; zero access to GCash receipts or settings).
- Live kit-claiming progress bar overall and per singlet size.
- Server-synced per-category Finish-Line QR Timer (separate Start Gun clocks for 10K, 5K, 3K across all crew phones).
- Automatic official results publishing (plus CSV upload support).

4. PEACE OF MIND & COMPLIANCE
- Draft Review Safeguard: Preview your unpublished page and confirm prices/details before going live.
- Branded confirmation emails (noreply@genxrunning.com) and 1-click Messenger/SMS reminder templates for unclaimed kits, race-day briefing, and post-race results.
- Digital waiver (RA 8792 timestamp), custom per-event Refund Policy, Terms of Use, and Privacy Notice (RA 10173).
- Installable mobile-first web app (PWA) on a clean .com domain (reg.genxrunning.com).

SIMPLE PRICING
- Setup Fee: ₱0 upfront
- Payment Gateway Fee: 0%
- Platform Fee: ₱30 per approved runner only (pending or rejected entries are free)

Ready to launch? Submit your race details and assets in 5 minutes here:
https://reg.genxrunning.com/onboard

Happy to walk you through a quick demo or customize this page with your official poster and pricing anytime.

Best regards,
GEN-X RUNNING
https://genxrunning.com | hello@genxrunning.com | https://www.facebook.com/GenXRunning/`;
}

export function QuickPitchDemoCard({ onCreated }: QuickPitchDemoCardProps) {
  const [open, setOpen] = useState(false);
  const [eventFormat, setEventFormat] = useState<EventType>("regular");
  const [title, setTitle] = useState("");
  const [city, setCity] = useState("Tagaytay City, Cavite");
  const [preset, setPreset] = useState<"short" | "half">("short");
  const [status, setStatus] = useState<EventStatus>("published");
  const [posterUrl, setPosterUrl] = useState("");
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createdEvent, setCreatedEvent] = useState<EventWithConfig | null>(null);
  const [copiedKey, setCopiedKey] = useState<
    "" | "link" | "messenger" | "email"
  >("");
  const [error, setError] = useState("");

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://reg.genxrunning.com";

  const handlePosterUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploadingPoster(true);
    try {
      const url = await uploadEventAsset(file, "posters");
      setPosterUrl(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Poster upload failed."
      );
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Enter a sample event or client name.");
      return;
    }

    setCreating(true);
    setError("");
    try {
      const selectedPreset = PRESETS[preset];
      const suffix = Math.random().toString(36).slice(2, 5);
      const baseSlug = slugify(cleanTitle) || "sample-run";
      const slug = `${baseSlug}-demo-${suffix}`;

      const nowMs = Date.now();
      const eventDate = new Date(nowMs + 45 * 24 * 3600 * 1000);
      const earlyBirdUntil = new Date(nowMs + 20 * 24 * 3600 * 1000);

      let created: EventWithConfig;
      if (eventFormat === "virtual") {
        const challengeStart = new Date(nowMs);
        const challengeEnd = new Date(nowMs + 30 * 24 * 3600 * 1000); // 31-day inclusive window
        const displayTitle = /demo/i.test(cleanTitle)
          ? cleanTitle
          : `${cleanTitle} (Demo)`;
        created = await upsertEventWithConfig({
          slug,
          title: displayTitle,
          subtitle: "SAMPLE PREVIEW — DO NOT PAY · Virtual Run Demo",
          description:
            "SAMPLE PREVIEW — DO NOT PAY. This demo showcases a GenX-Racereg Virtual Run with Free Digital (₱0) entry, instant E-Bib download, Strava/Garmin/NRC/treadmill proof verification, public RA 10173-safe leaderboard, and optional physical Finisher Kit upgrades.",
          event_type: "virtual",
          virtual_mode: "both",
          challenge_start_date: challengeStart.toISOString(),
          challenge_end_date: challengeEnd.toISOString(),
          submission_grace_days: 3,
          allow_free_digital_tier: true,
          no_completion_no_reward: true,
          singlet_enabled: false,
          finisher_shirt_enabled: true,
          medal_only_price_php: 595,
          medal_shirt_price_php: 1095,
          shipping_rates_json: {
            NCR: 100,
            Luzon: 100,
            Visayas: 120,
            Mindanao: 130,
            Island: 150
          },
          event_date: challengeEnd.toISOString(),
          gun_start_note:
            "Run or walk anywhere · Upload Strava, Garmin, NRC, Apple Health, or treadmill proof",
          venue: "Anywhere (Virtual Run)",
          city: city.trim() || "Nationwide, Philippines",
          organizer_name: cleanTitle,
          organizer_contact: "hello@genxrunning.com",
          poster_url: posterUrl.trim() || selectedPreset.poster,
          gcash_account_name: "DEMO ONLY — DO NOT PAY",
          gcash_number: "0900 000 0000",
          gcash_qr_url: "",
          admin_fee_php: 30,
          shipping_enabled: true,
          shipping_fee_php: 100,
          discount_enabled: false,
          discount_percent: 0,
          bulk_promo_enabled: false,
          bulk_promo_buy_count: 10,
          refund_policy:
            "DEMO ONLY — DO NOT PAY. Free Digital entries are exempt from the ₱30 web admin fee; billing applies only to approved paid virtual entries and kit upgrades.",
          early_bird_until: null,
          waiver_text: buildDefaultWaiver(displayTitle, "virtual"),
          status,
          categories: VIRTUAL_DEMO_CATEGORIES,
          shirt_sizes: [
            { size_code: "XS", size_label: "Extra Small", stock_cap: 100, sort_order: 1 },
            { size_code: "S", size_label: "Small", stock_cap: 100, sort_order: 2 },
            { size_code: "M", size_label: "Medium", stock_cap: 100, sort_order: 3 },
            { size_code: "L", size_label: "Large", stock_cap: 100, sort_order: 4 },
            { size_code: "XL", size_label: "Extra Large", stock_cap: 100, sort_order: 5 },
            { size_code: "2XL", size_label: "2X Large", stock_cap: 100, sort_order: 6 }
          ]
        });
      } else {
        created = await upsertEventWithConfig({
          slug,
          title: cleanTitle,
          subtitle: "Sample Registration Page — Live GenX-Racereg Demo",
          description:
            "This is a sample pitch preview showing how runners register online with Direct GCash payment, live singlet stock limits, group 10+1 promos, discounts, digital waivers, and instant QR Race Passes.",
          event_date: eventDate.toISOString(),
          gun_start_note: "Assembly 4:30 AM · First Gun Start 5:15 AM",
          venue: "Main Sports Complex & Activity Grounds",
          city: city.trim() || "Cavite",
          organizer_name: cleanTitle,
          organizer_contact: "hello@genxrunning.com",
          poster_url: posterUrl.trim() || selectedPreset.poster,
          gcash_account_name: "DEMO ONLY — DO NOT PAY",
          gcash_number: "0900 000 0000",
          gcash_qr_url: "",
          admin_fee_php: 30,
          shipping_enabled: true,
          shipping_fee_php: 150,
          discount_enabled: true,
          discount_percent: 20,
          bulk_promo_enabled: true,
          bulk_promo_buy_count: 10,
          refund_policy:
            "Demo preview only. Registration fees go directly to the organizer's GCash account. Each organizer sets their own refund, cancellation, and postponement policy.",
          early_bird_until: earlyBirdUntil.toISOString(),
          waiver_text: buildDefaultWaiver(cleanTitle, "regular"),
          status,
          categories: selectedPreset.categories,
          shirt_sizes: [
            { size_code: "XS", size_label: "Extra Small", stock_cap: 40, sort_order: 1 },
            { size_code: "S", size_label: "Small", stock_cap: 80, sort_order: 2 },
            { size_code: "M", size_label: "Medium", stock_cap: 120, sort_order: 3 },
            { size_code: "L", size_label: "Large", stock_cap: 120, sort_order: 4 },
            { size_code: "XL", size_label: "Extra Large", stock_cap: 80, sort_order: 5 },
            { size_code: "2XL", size_label: "2X Large", stock_cap: 40, sort_order: 6 }
          ]
        });
      }

      setCreatedEvent(created);
      setTitle("");
      setPosterUrl("");
      await onCreated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create pitch demo."
      );
    } finally {
      setCreating(false);
    }
  };

  const demoUrl = createdEvent ? `${origin}/r/${createdEvent.slug}` : null;
  const pitchTitle = createdEvent?.title ?? (title.trim() || null);

  const copyText = async (
    key: "link" | "messenger" | "email",
    value: string
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-2xl bg-abyss text-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Sparkles className="w-5 h-5 text-track-300 mt-0.5 shrink-0" />
          <div>
            <h3 className="font-display font-bold text-lg leading-tight">
              Quick Pitch Demo Event &amp; Pitch Templates
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Spin up a sample page with the client&apos;s own poster, or copy a
              full features &amp; benefits pitch for Messenger or Email.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              copyText(
                "messenger",
                buildMessengerPitch(pitchTitle, demoUrl)
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 border border-petroleum-700 text-xs font-semibold text-white transition-colors duration-150"
          >
            {copiedKey === "messenger" ? (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <MessageCircle className="w-3.5 h-3.5 text-track-300" />
            )}
            {copiedKey === "messenger" ? "Copied!" : "Copy Messenger Pitch"}
          </button>
          <button
            type="button"
            onClick={() =>
              copyText("email", buildEmailPitch(pitchTitle, demoUrl))
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 border border-petroleum-700 text-xs font-semibold text-white transition-colors duration-150"
          >
            {copiedKey === "email" ? (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Mail className="w-3.5 h-3.5 text-track-300" />
            )}
            {copiedKey === "email" ? "Copied!" : "Copy Email Pitch"}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen((v) => !v);
              setError("");
            }}
            className="px-4 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold transition-colors duration-150 shrink-0"
          >
            {open ? "Hide Form" : "+ Create Pitch Demo"}
          </button>
        </div>
      </div>

      {open && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 pt-3 border-t border-petroleum-800"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">
              Event Format:
            </span>
            <div
              role="tablist"
              aria-label="Quick pitch demo format"
              className="inline-flex rounded-xl bg-petroleum-900 border border-petroleum-700 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={eventFormat === "regular"}
                onClick={() => {
                  setEventFormat("regular");
                  if (city === "Nationwide, Philippines") {
                    setCity("Tagaytay City, Cavite");
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  eventFormat === "regular"
                    ? "bg-track-400 text-abyss"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Regular In-Person
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={eventFormat === "virtual"}
                onClick={() => {
                  setEventFormat("virtual");
                  if (city === "Tagaytay City, Cavite") {
                    setCity("Nationwide, Philippines");
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  eventFormat === "virtual"
                    ? "bg-indigo-500 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Virtual Run
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                eventFormat === "virtual"
                  ? "Client / Event Name (e.g. PeakStride Virtual)"
                  : "Client / Event Name (e.g. Naga Fun Run)"
              }
              className="px-3.5 py-2.5 rounded-xl bg-petroleum-900 border border-petroleum-700 text-sm text-white placeholder:text-slate-400 lg:col-span-2"
            />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={
                eventFormat === "virtual" ? "Coverage Area" : "City / Province"
              }
              className="px-3.5 py-2.5 rounded-xl bg-petroleum-900 border border-petroleum-700 text-sm text-white placeholder:text-slate-400"
            />
            {eventFormat === "virtual" ? (
              <div className="px-3 py-2 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-100 text-[11px] font-semibold flex items-center">
                Hybrid: ₱0 / ₱595 / ₱1,095
              </div>
            ) : (
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as "short" | "half")}
                className="px-3.5 py-2.5 rounded-xl bg-petroleum-900 border border-petroleum-700 text-sm text-white"
              >
                <option value="short">3K / 5K / 10K</option>
                <option value="half">5K / 10K / 21K</option>
              </select>
            )}
          </div>

          {eventFormat === "virtual" && (
            <p className="text-[11px] text-indigo-200 bg-indigo-950/60 border border-indigo-500/30 rounded-xl px-3 py-2">
              Seeds a paid-first hybrid Virtual Run: <strong>5K Digital Only (₱0)</strong>,{" "}
              <strong>25K Finisher Medal (₱595)</strong>,{" "}
              <strong>50K &amp; 100K Medal + Finisher Shirt (₱1,095)</strong> with XS–2XL
              shirts, 5-region shipping (NCR ₱100 · Luzon ₱100 · Visayas ₱120 · Mindanao ₱130 · Island ₱150),
              and <strong>DEMO ONLY — DO NOT PAY</strong> payment info.
            </p>
          )}

          {/* Optional Event Poster Upload */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-petroleum-900 border border-petroleum-700 p-3">
            {posterUrl ? (
              <img
                src={posterUrl}
                alt="Demo event poster preview"
                className="w-20 h-12 rounded-lg object-cover border border-petroleum-600 shrink-0"
              />
            ) : (
              <img
                src={PRESETS[preset].poster}
                alt="Default sample poster"
                className="w-20 h-12 rounded-lg object-cover border border-petroleum-700 opacity-70 shrink-0"
              />
            )}
            <div className="flex-1 min-w-[160px]">
              <p className="text-xs font-semibold text-white">
                {posterUrl
                  ? "Custom client poster attached"
                  : "Optional: Upload Client's Event Poster"}
              </p>
              <p className="text-[11px] text-slate-400">
                Shows their poster on the demo link and Send-Off cards (uses a
                sample poster if left blank).
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 border border-petroleum-600 text-xs font-semibold text-white cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5 text-track-300" />
              {uploadingPoster ? "Uploading..." : posterUrl ? "Change" : "Upload Poster"}
              <input
                type="file"
                accept="image/*"
                onChange={handlePosterUpload}
                className="sr-only"
              />
            </label>
            {posterUrl && (
              <button
                type="button"
                onClick={() => setPosterUrl("")}
                aria-label="Remove uploaded poster"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-petroleum-800"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={status === "published"}
                onChange={(e) =>
                  setStatus(e.target.checked ? "published" : "draft")
                }
                className="h-4 w-4 rounded border-petroleum-600"
              />
              Publish immediately so client can open link without login
            </label>

            <button
              type="submit"
              disabled={creating || uploadingPoster}
              className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-abyss text-xs font-extrabold transition-colors duration-150 disabled:opacity-50"
            >
              {creating ? "Creating Demo..." : "Generate Demo Page"}
            </button>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-300">{error}</p>
          )}
        </form>
      )}

      {createdEvent && demoUrl && (
        <div className="rounded-xl bg-petroleum-900 border border-petroleum-700 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Pitch Demo Ready!
              </p>
              <p className="font-mono text-xs text-slate-200 break-all mt-0.5">
                {demoUrl}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-track-400 hover:bg-track-300 text-abyss text-xs font-bold"
              >
                Open Preview
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => copyText("link", demoUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-white text-xs font-semibold"
              >
                {copiedKey === "link" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === "link" ? "Link Copied" : "Copy Link"}
              </button>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    "messenger",
                    buildMessengerPitch(createdEvent.title, demoUrl)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold"
              >
                {copiedKey === "messenger" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <MessageCircle className="w-3.5 h-3.5" />
                )}
                {copiedKey === "messenger"
                  ? "Copied!"
                  : "Copy Messenger Pitch"}
              </button>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    "email",
                    buildEmailPitch(createdEvent.title, demoUrl)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold"
              >
                {copiedKey === "email" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Mail className="w-3.5 h-3.5" />
                )}
                {copiedKey === "email" ? "Copied!" : "Copy Email Pitch"}
              </button>
            </div>
          </div>
          <EventQrCard
            slug={createdEvent.slug}
            title={createdEvent.title}
            eventDate={createdEvent.event_date}
            city={createdEvent.city}
            organizerName={createdEvent.organizer_name}
            variant="dark"
          />
          <p className="text-[11px] text-slate-400">
            Delete or archive this demo event from the list below anytime once
            your pitch is done.
          </p>
        </div>
      )}
    </div>
  );
}
