"use client";

import { Check, Copy, ExternalLink, Sparkles } from "lucide-react";
import { useState } from "react";
import { upsertEventWithConfig } from "@/lib/data-service";
import { slugify } from "@/lib/format";
import type { EventStatus, EventWithConfig, UpsertCategoryInput } from "@/lib/types";

interface QuickPitchDemoCardProps {
  onCreated: () => Promise<void> | void;
}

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

export function QuickPitchDemoCard({ onCreated }: QuickPitchDemoCardProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [city, setCity] = useState("Tagaytay City, Cavite");
  const [preset, setPreset] = useState<"short" | "half">("short");
  const [status, setStatus] = useState<EventStatus>("published");
  const [creating, setCreating] = useState(false);
  const [createdEvent, setCreatedEvent] = useState<EventWithConfig | null>(null);
  const [copiedKey, setCopiedKey] = useState<"" | "link" | "pitch">("");
  const [error, setError] = useState("");

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://reg.genxrunning.com";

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

      const eventDate = new Date(Date.now() + 45 * 24 * 3600 * 1000);
      const earlyBirdUntil = new Date(Date.now() + 20 * 24 * 3600 * 1000);

      const created = await upsertEventWithConfig({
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
        poster_url: selectedPreset.poster,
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
        waiver_text:
          "Sample waiver: I confirm I am physically fit to participate and release the event organizer from liability for any injury or loss during the event.",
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

      setCreatedEvent(created);
      setTitle("");
      await onCreated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create pitch demo."
      );
    } finally {
      setCreating(false);
    }
  };

  const demoUrl = createdEvent ? `${origin}/r/${createdEvent.slug}` : "";
  const pitchMessage = createdEvent
    ? `Hi! I made a quick sample registration page for ${createdEvent.title} so you can see how GenX-Racereg looks for your runners:\n\n${demoUrl}\n\nWhat's included (₱0 setup, 0% payment gateway fee):\n• Direct GCash to your own account\n• Live singlet & slot limits + early-bird rates\n• Group 10+1 promo, Senior/PWD/Student discounts & shipping\n• Instant QR Race Pass + viral "I'm Running!" photo card\n• Race-day /scan Crew PIN kit scanner & finish-line QR timer\n• Race results, finisher cards & event photos section\n\nJust ₱30 per approved runner. Let me know if you'd like us to customize it with your real poster and details!`
    : "";

  const copyText = async (key: "link" | "pitch", value: string) => {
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
              Quick Pitch Demo Event (10 Seconds)
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Spin up a realistic sample registration page with all features
              enabled so potential clients can preview their race immediately.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setError("");
          }}
          className="px-4 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold transition-colors duration-150 shrink-0"
        >
          {open ? "Hide" : "+ Create Pitch Demo"}
        </button>
      </div>

      {open && (
        <form onSubmit={handleCreate} className="space-y-3 pt-2 border-t border-petroleum-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Client / Event Name (e.g. Naga Fun Run)"
              className="px-3.5 py-2.5 rounded-xl bg-petroleum-900 border border-petroleum-700 text-sm text-white placeholder:text-slate-400 lg:col-span-2"
            />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City / Province"
              className="px-3.5 py-2.5 rounded-xl bg-petroleum-900 border border-petroleum-700 text-sm text-white placeholder:text-slate-400"
            />
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as "short" | "half")}
              className="px-3.5 py-2.5 rounded-xl bg-petroleum-900 border border-petroleum-700 text-sm text-white"
            >
              <option value="short">3K / 5K / 10K</option>
              <option value="half">5K / 10K / 21K</option>
            </select>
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
              disabled={creating}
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

      {createdEvent && (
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
                onClick={() => copyText("pitch", pitchMessage)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold"
              >
                {copiedKey === "pitch" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === "pitch" ? "Pitch Copied!" : "Copy Pitch Message"}
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Delete or archive this demo event from the list below anytime once
            your pitch is done.
          </p>
        </div>
      )}
    </div>
  );
}
