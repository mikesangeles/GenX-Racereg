"use client";

import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  MessageCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  submitOnboardingIntake,
  uploadOnboardingAsset
} from "@/lib/data-service";
import { formatTimestamp, fromDateTimeLocalInputValue } from "@/lib/format";
import { distributeStockCaps, parseStockCapsText } from "@/lib/types";
import type {
  CustomApparelItem,
  EntitlementImage,
  EventType,
  UpsertCategoryInput,
  UpsertShirtSizeInput,
  VirtualMode
} from "@/lib/types";

import { buildDefaultWaiver } from "@/lib/waiver";

const DEFAULT_SHIRTS: UpsertShirtSizeInput[] = [
  { size_code: "XS", size_label: "Extra Small", stock_cap: 30, sort_order: 1 },
  { size_code: "S", size_label: "Small", stock_cap: 60, sort_order: 2 },
  { size_code: "M", size_label: "Medium", stock_cap: 100, sort_order: 3 },
  { size_code: "L", size_label: "Large", stock_cap: 80, sort_order: 4 },
  { size_code: "XL", size_label: "Extra Large", stock_cap: 40, sort_order: 5 },
  { size_code: "2XL", size_label: "2X Large", stock_cap: 20, sort_order: 6 }
];

export function OnboardingIntakeClient() {
  const [organizerName, setOrganizerName] = useState("");
  const [organizerEmail, setOrganizerEmail] = useState("");
  const [organizerContact, setOrganizerContact] = useState("");
  const [organizerMessengerUrl, setOrganizerMessengerUrl] = useState("");
  const [organizerIdUrl, setOrganizerIdUrl] = useState("");
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [agreementAcceptedAt, setAgreementAcceptedAt] = useState("");
  const [organizerConfirmed, setOrganizerConfirmed] = useState(false);

  const [eventTitle, setEventTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [gunStartNote, setGunStartNote] = useState("");
  const [venue, setVenue] = useState("");
  const [city, setCity] = useState("");

  const [gcashAccountName, setGcashAccountName] = useState("");
  const [gcashNumber, setGcashNumber] = useState("");
  const [gcashQrUrl, setGcashQrUrl] = useState("");
  const [organizerAbsorbsAdminFee, setOrganizerAbsorbsAdminFee] =
    useState(false);
  const [posterUrl, setPosterUrl] = useState("");
  const [entitlementImages, setEntitlementImages] = useState<
    EntitlementImage[]
  >([]);

  const [earlyBirdUntil, setEarlyBirdUntil] = useState("");
  const [eventType, setEventType] = useState<EventType>("regular");
  const [challengeStartDate, setChallengeStartDate] = useState("");
  const [virtualMode, setVirtualMode] = useState<VirtualMode>("cumulative");
  const [freeDigitalOnlyNoGcash, setFreeDigitalOnlyNoGcash] = useState(false);
  const [medalOnlyPricePhp, setMedalOnlyPricePhp] = useState("");
  const [medalShirtPricePhp, setMedalShirtPricePhp] = useState("");
  const [regionalShipping, setRegionalShipping] = useState<Record<string, string>>({
    NCR: "100",
    Luzon: "100",
    Visayas: "120",
    Mindanao: "130",
    Island: "150"
  });
  const [submissionGraceDays, setSubmissionGraceDays] = useState(3);
  const [noCompletionNoReward, setNoCompletionNoReward] = useState(true);
  const [singletEnabled, setSingletEnabled] = useState(true);
  const [finisherShirtEnabled, setFinisherShirtEnabled] = useState(true);
  const [customFinisherStock, setCustomFinisherStock] = useState(false);
  const [finisherShirtStock, setFinisherShirtStock] = useState<
    Record<string, number>
  >({});
  const [customApparelItems, setCustomApparelItems] = useState<
    Array<{ id: string; label: string; optionsText: string; stockText: string }>
  >([]);
  const [shippingEnabled, setShippingEnabled] = useState(false);
  const [shippingFeePhp, setShippingFeePhp] = useState(150);
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(20);
  const [bulkPromoEnabled, setBulkPromoEnabled] = useState(false);
  const [bulkPromoBuyCount, setBulkPromoBuyCount] = useState(10);

  const [requestPromoKit, setRequestPromoKit] = useState(true);
  const [notes, setNotes] = useState("");
  const [waiverCustomized, setWaiverCustomized] = useState(false);
  const [waiverText, setWaiverText] = useState(() =>
    buildDefaultWaiver("", "regular")
  );

  const [categories, setCategories] = useState<UpsertCategoryInput[]>([
    {
      name: "5K Fun Run",
      distance_label: "5K",
      early_bird_fee_php: 550,
      regular_fee_php: 650,
      slot_cap: 150,
      bib_prefix: "5K-",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt",
      sort_order: 1
    },
    {
      name: "10K Challenge",
      distance_label: "10K",
      early_bird_fee_php: 750,
      regular_fee_php: 850,
      slot_cap: 150,
      bib_prefix: "10K-",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt",
      sort_order: 2
    }
  ]);

  const [shirtSizes, setShirtSizes] =
    useState<UpsertShirtSizeInput[]>(DEFAULT_SHIRTS);

  const [uploadingField, setUploadingField] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedResult, setSubmittedResult] = useState<{
    eventId: string;
    slug: string;
    eventTitle: string;
  } | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  const handleCopyMessengerTemplate = async () => {
    const template = [
      `GENX-RACEREG ONBOARDING DETAILS`,
      ``,
      `1. ORGANIZER INFO`,
      `- Organizer / Club Name: `,
      `- Email Address (for Portal Login): `,
      `- Mobile Number: `,
      `- Facebook / Messenger Link: `,
      `- Valid Gov ID Photo: (Attach photo matching GCash name)`,
      ``,
      `2. EVENT DETAILS`,
      `- Event Title: `,
      `- Tagline / Subtitle: `,
      `- Race Date & Assembly Time: `,
      `- Gun Start Times: `,
      `- Venue & City/Province: `,
      `- Event Notes (kit claiming schedule, route, prizes): `,
      ``,
      `3. GCASH & ASSETS`,
      `- GCash Account Name: `,
      `- GCash Number: `,
      `- Attached Photos: GCash QR, Singlet, Medal, Finisher Shirt, Logo, Event Poster`,
      `- Request Free Event Poster (w/ QR) + 15s Video Teaser? (Yes / No): Yes`,
      ``,
      `4. CATEGORIES & SHIRT STOCK`,
      `- Categories (Name, Early Bird ₱, Regular ₱, Slot Cap, Inclusions): `,
      `- Early Bird Cutoff Date (optional): `,
      `- Singlet Size Stock Caps (XS / S / M / L / XL / 2XL): `,
      ``,
      `5. OPTIONAL PERKS & WAIVER`,
      `- Race-Kit Shipping (Yes/No & Flat Fee ₱): `,
      `- Senior / PWD / Student Discount (Yes/No & %): `,
      `- 10+1 Bulk Group Promo (Yes/No): `,
      `- Custom Waiver / Design Notes: `,
      ``,
      `BILLING & RESPONSIBILITY CONFIRMATION:`,
      `I agree to GenX-Racereg's ₱30 per approved runner web admin fee (settled weekly or per milestone within 48 hrs; pending/rejected cost ₱0). All GCash payments go directly to my account, and I am solely responsible for event permits, safety, entitlements, and refunds. — AGREED`
    ].join("\n");

    try {
      await navigator.clipboard.writeText(template);
      setCopiedTemplate(true);
      setTimeout(() => setCopiedTemplate(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleUpload = async (
    file: File | undefined,
    folder: "posters" | "gcash-qr" | "entitlements" | "ids",
    onDone: (url: string) => void,
    fieldKey: string
  ) => {
    if (!file) return;
    setError("");
    setUploadingField(fieldKey);
    try {
      const url = await uploadOnboardingAsset(file, folder);
      onDone(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingField("");
    }
  };

  const handleAgreementChange = (checked: boolean) => {
    setAgreementAccepted(checked);
    setAgreementAcceptedAt(checked ? new Date().toISOString() : "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!agreementAccepted || !agreementAcceptedAt) {
      setError(
        "Please read and accept the Organizer Terms & Billing Agreement before submitting."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitOnboardingIntake({
        organizer_name: organizerName,
        organizer_email: organizerEmail,
        organizer_contact: organizerContact,
        organizer_messenger_url: organizerMessengerUrl,
        organizer_id_url: organizerIdUrl,
        event_title: eventTitle,
        subtitle,
        description,
        event_date:
          fromDateTimeLocalInputValue(eventDate) || new Date().toISOString(),
        gun_start_note: gunStartNote,
        venue,
        city,
        poster_url: posterUrl,
        entitlement_images: entitlementImages.filter((item) =>
          Boolean(item.image_url.trim())
        ),
        gcash_account_name: gcashAccountName,
        gcash_number: gcashNumber,
        gcash_qr_url: gcashQrUrl,
        organizer_absorbs_admin_fee: organizerAbsorbsAdminFee,
        early_bird_until: fromDateTimeLocalInputValue(earlyBirdUntil),
        event_type: eventType,
        ...(eventType === "virtual"
          ? {
              virtual_mode: virtualMode,
              challenge_start_date:
                fromDateTimeLocalInputValue(challengeStartDate) || null
            }
          : {}),
        singlet_enabled: singletEnabled,
        finisher_shirt_enabled: finisherShirtEnabled,
        finisher_shirt_stock:
          finisherShirtEnabled && customFinisherStock
            ? finisherShirtStock
            : {},
        custom_apparel_items: customApparelItems
          .filter((item) => item.label.trim())
          .map((item) => ({
            id:
              item.id ||
              item.label
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-"),
            label: item.label.trim(),
            options: item.optionsText
              .split(",")
              .map((opt) => opt.trim())
              .filter(Boolean),
            stock_caps: parseStockCapsText(item.stockText)
          })) as CustomApparelItem[],
        shipping_enabled: shippingEnabled,
        shipping_fee_php: shippingFeePhp,
        discount_enabled: discountEnabled,
        discount_percent: discountPercent,
        bulk_promo_enabled: bulkPromoEnabled,
        bulk_promo_buy_count: bulkPromoBuyCount,
        waiver_text:
          waiverText.trim() || buildDefaultWaiver(eventTitle, eventType),
        request_promo_kit: requestPromoKit,
        notes:
          eventType === "virtual"
            ? [
                notes.trim(),
                `[Virtual Setup] Grace Days: ${submissionGraceDays} · No Completion, No Reward: ${noCompletionNoReward ? "Yes" : "No"}${
                  medalOnlyPricePhp.trim() ? ` · Medal Only Upgrade: ₱${medalOnlyPricePhp.trim()}` : ""
                }${
                  medalShirtPricePhp.trim() ? ` · Medal + Shirt Upgrade: ₱${medalShirtPricePhp.trim()}` : ""
                }${
                  shippingEnabled
                    ? ` · Regional Shipping: NCR ₱${regionalShipping.NCR || "0"} / Luzon ₱${regionalShipping.Luzon || "0"} / Visayas ₱${regionalShipping.Visayas || "0"} / Mindanao ₱${regionalShipping.Mindanao || "0"} / Island ₱${regionalShipping.Island || "0"}`
                    : ""
                }`
              ]
                .filter(Boolean)
                .join("\n\n")
            : notes,
        agreement_accepted: true,
        agreement_accepted_at: agreementAcceptedAt,
        categories: categories.map((c, idx) => ({ ...c, sort_order: idx + 1 })),
        shirt_sizes:
          singletEnabled || finisherShirtEnabled
            ? shirtSizes.map((s, idx) => ({ ...s, sort_order: idx + 1 }))
            : []
      });
      setSubmittedResult({
        eventId: res.eventId,
        slug: res.slug,
        eventTitle
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit onboarding form."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14 space-y-6">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h1 className="font-display font-bold text-2xl text-emerald-950">
                Race Details &amp; Assets Received!
              </h1>
              <p className="text-sm text-emerald-900">
                We created a draft page for{" "}
                <strong>{submittedResult.eventTitle}</strong> and notified
                GEN-X RUNNING. We&apos;ll send your live registration link and
                organizer login shortly.
              </p>
            </div>
          </div>
          {requestPromoKit && (
            <p className="text-xs font-semibold text-emerald-800 bg-white/80 border border-emerald-200 rounded-xl px-3.5 py-2.5">
              Free Onboarding Bonus noted: We&apos;ll prepare your custom Event
              Poster (with embedded QR code) and 15-second video teaser!
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold transition-colors duration-150"
          >
            Back to Home
          </Link>
          <a
            href="https://www.facebook.com/GenXRunning/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-paper-50 text-slate-800 text-sm font-semibold"
          >
            <MessageCircle className="w-4 h-4 text-gcash" />
            Message GenX-Racereg Support
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6 overflow-x-hidden">
      <div className="rounded-2xl bg-abyss text-white p-5 sm:p-8 space-y-3">
        <p className="text-xs font-extrabold uppercase tracking-wider text-track-300">
          For Race Organizers Only · ₱0 Upfront Setup · 5-Minute Setup
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
          Host Your Own Race on GenX-Racereg
        </h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
          Fill out your race details and GCash QR below. Singlet and medal
          photos are optional at initial submission and can be sent via
          Messenger later. We&apos;ll build your draft page automatically and
          send your live link + organizer login.
        </p>
      </div>

      {/* Participant Redirect Callout Banner */}
      <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className="text-sm font-extrabold text-amber-950">
            Want to join a run as a participant?
          </p>
          <p className="text-xs sm:text-sm text-amber-900">
            This form is only for race organizers hosting their own event on GenX-Racereg. To register as a runner, go to our active events page.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors duration-150"
        >
          Register as a Runner
        </Link>
      </div>

      {/* Messenger Alternative Banner */}
      <div className="rounded-2xl bg-gcash-soft border border-blue-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-slate-900">
            Don&apos;t want to fill out the form yourself?
          </p>
          <p className="text-xs text-slate-600">
            Copy our Messenger template, fill in your details, and send it with your photos directly on Facebook Messenger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyMessengerTemplate}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-blue-300 hover:bg-blue-50 text-gcash-dark text-xs font-bold transition-colors duration-150"
          >
            {copiedTemplate ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            {copiedTemplate ? "Template Copied!" : "Copy Messenger Template"}
          </button>
          <a
            href="https://www.facebook.com/GenXRunning/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gcash hover:bg-gcash-dark text-white text-xs font-bold transition-colors duration-150"
          >
            <MessageCircle className="w-4 h-4" />
            Send via Messenger
          </a>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Organizer Info */}
        <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-slate-900">
            1. Organizer Contact &amp; Verification
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Organizer / Club Name *
              </label>
              <input
                type="text"
                required
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                placeholder="e.g. Bicol Runners Club"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email Address (for Portal Login) *
              </label>
              <input
                type="email"
                required
                value={organizerEmail}
                onChange={(e) => setOrganizerEmail(e.target.value)}
                placeholder="organizer@email.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={organizerContact}
                onChange={(e) => setOrganizerContact(e.target.value)}
                placeholder="0917 000 0000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Facebook / Messenger Name or Link *
              </label>
              <input
                type="text"
                required
                value={organizerMessengerUrl}
                onChange={(e) => setOrganizerMessengerUrl(e.target.value)}
                placeholder="Page/Profile name or https://m.me/yourname"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="sm:col-span-2 space-y-2 pt-1">
              <label className="block text-sm font-medium text-slate-700">
                Organizer Valid Government ID (recommended for faster approval &amp; GCash verification)
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-400 hover:border-track-600 bg-paper-50 cursor-pointer text-sm font-semibold text-slate-800">
                <Upload className="w-4 h-4 text-track-700" />
                {uploadingField === "org-id"
                  ? "Uploading ID..."
                  : organizerIdUrl
                  ? "Valid ID uploaded (Replace)"
                  : "Upload Organizer Valid ID (matches GCash account name)"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleUpload(
                      e.target.files?.[0],
                      "ids",
                      setOrganizerIdUrl,
                      "org-id"
                    )
                  }
                  className="sr-only"
                />
              </label>
              <p className="text-xs text-slate-500">
                Stored privately for GCash verification only. Never shown publicly. Deleted on request under RA 10173.
              </p>
              {organizerIdUrl &&
                (organizerIdUrl.startsWith("data:") ? (
                  <img
                    src={organizerIdUrl}
                    alt="Organizer Valid ID"
                    className="h-28 object-contain rounded-xl border border-paper-200 bg-white p-1"
                  />
                ) : (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Valid ID uploaded securely to private storage
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* 2. Event Details */}
        <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-slate-900">
            2. Event Information
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper-50 border border-paper-200 p-3.5">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Event Format *
              </p>
              <p className="text-xs text-slate-500">
                Select Virtual Run if runners complete the distance anywhere on
                their own (no physical venue/gun start).
              </p>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-white border border-paper-200">
              <button
                type="button"
                onClick={() => {
                  setEventType("regular");
                  if (venue.trim() === "Anywhere (Virtual Run)") setVenue("");
                  if (city.trim() === "Nationwide, Philippines") setCity("");
                  if (!waiverCustomized) {
                    setWaiverText(buildDefaultWaiver(eventTitle, "regular"));
                  }
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors duration-150 ${
                  eventType === "regular"
                    ? "bg-abyss text-track-300"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Regular In-Person
              </button>
              <button
                type="button"
                onClick={() => {
                  setEventType("virtual");
                  setShippingEnabled(true);
                  if (!venue.trim()) setVenue("Anywhere (Virtual Run)");
                  if (!city.trim()) setCity("Nationwide, Philippines");
                  if (!waiverCustomized) {
                    setWaiverText(buildDefaultWaiver(eventTitle, "virtual"));
                  }
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors duration-150 ${
                  eventType === "virtual"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Virtual Run
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Event Title *
              </label>
              <input
                type="text"
                required
                value={eventTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setEventTitle(val);
                  if (!waiverCustomized) {
                    setWaiverText(buildDefaultWaiver(val, eventType));
                  }
                }}
                placeholder="e.g. Mayon Sunrise Charity Run 2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            {eventType === "virtual" && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Challenge Start Date *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={challengeStartDate}
                    onChange={(e) => setChallengeStartDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Virtual Mode
                  </label>
                  <select
                    value={virtualMode}
                    onChange={(e) => setVirtualMode(e.target.value as VirtualMode)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="cumulative">Cumulative KM</option>
                    <option value="single">Single Run</option>
                    <option value="both">Both (Single or Cumulative)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Submission Grace Days
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={submissionGraceDays}
                    onChange={(e) =>
                      setSubmissionGraceDays(
                        e.target.value === ""
                          ? 0
                          : Math.max(0, Math.min(30, Number(e.target.value) || 0))
                      )
                    }
                    placeholder="3"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Extra days after the challenge ends to upload final run proof.
                  </p>
                </div>
                <div className="flex items-center">
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-indigo-200 bg-indigo-50/50 cursor-pointer w-full">
                    <input
                      type="checkbox"
                      checked={noCompletionNoReward}
                      onChange={(e) => setNoCompletionNoReward(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-indigo-600 shrink-0"
                    />
                    <span className="text-xs leading-snug text-slate-800">
                      <span className="block font-semibold text-indigo-950">
                        No Completion, No Reward
                      </span>
                      <span className="block text-slate-600 mt-0.5">
                        Physical finisher kits ship only after target KM is verified.
                      </span>
                    </span>
                  </label>
                </div>
              </>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {eventType === "virtual" ? "Run Window Deadline / Target Date *" : "Race Date & Assembly Time *"}
              </label>
              <input
                type="datetime-local"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {eventType === "virtual" ? "Tracking / Proof Submission Note" : "Gun Start Note"}
              </label>
              <input
                type="text"
                value={gunStartNote}
                onChange={(e) => setGunStartNote(e.target.value)}
                placeholder={eventType === "virtual" ? "e.g. Submit Strava / GPS screenshot; kits ship after window" : "e.g. 21K 4:30 AM · 10K 5:00 AM · 5K 5:30 AM"}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {eventType === "virtual" ? "Platform / Location *" : "Venue *"}
              </label>
              <input
                type="text"
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder={eventType === "virtual" ? "e.g. Anywhere (Virtual Run)" : "e.g. Legazpi Boulevard"}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {eventType === "virtual" ? "Coverage Area *" : "City / Province *"}
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={eventType === "virtual" ? "e.g. Nationwide, Philippines" : "e.g. Legazpi City, Albay"}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Tagline / Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short one-liner for your event card"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {eventType === "virtual"
                  ? "Challenge Rules, Proof Submission & Shipping Notes"
                  : "Event Details, Kit Claiming Schedule & Route Notes"}
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  eventType === "virtual"
                    ? "Share accepted tracking apps (Strava, Garmin, NRC, treadmill), proof rules, medal pre-order details, or shipping timelines..."
                    : "Share gun starts, kit claiming dates/venue, cash prizes, or beneficiary info..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
        </section>

        {/* 3. Payment, Assets & Admin Fee */}
        <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-5">
          <h2 className="font-display font-bold text-2xl text-slate-900">
            3. Payment, Assets &amp; Admin Fee
          </h2>
          <div className="rounded-xl bg-track-300/20 border border-track-500/40 p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={requestPromoKit}
                onChange={(e) => setRequestPromoKit(e.target.checked)}
                className="mt-1 w-4 h-4 accent-track-700"
              />
              <div>
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Sparkles className="w-4 h-4 text-track-700" />
                  Free Onboarding Bonus: Create my Event Poster (with embedded QR) + 15-second Video Teaser
                </span>
                <p className="text-xs text-slate-600 mt-0.5">
                  Upload your singlet, medal, and logo below — if you don&apos;t have an event poster yet, we&apos;ll design it for you free!
                </p>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                Event Poster (optional if requesting free poster)
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-400 hover:border-track-600 bg-paper-50 cursor-pointer text-sm font-semibold text-slate-800">
                <Upload className="w-4 h-4 text-track-700" />
                {uploadingField === "poster"
                  ? "Uploading poster..."
                  : posterUrl
                  ? "Poster uploaded (Replace)"
                  : "Upload Event Poster"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleUpload(
                      e.target.files?.[0],
                      "posters",
                      setPosterUrl,
                      "poster"
                    )
                  }
                  className="sr-only"
                />
              </label>
              {posterUrl && (
                <img
                  src={posterUrl}
                  alt="Uploaded poster"
                  className="w-full h-32 object-cover rounded-xl border border-paper-200"
                />
              )}
            </div>

            {eventType === "virtual" && (
              <label className="sm:col-span-2 flex items-start gap-2.5 cursor-pointer rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                <input
                  type="checkbox"
                  checked={freeDigitalOnlyNoGcash}
                  onChange={(e) => setFreeDigitalOnlyNoGcash(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">
                    Free Digital only for now (no GCash payments yet)
                  </span>
                  <span className="block text-xs text-slate-600 mt-0.5">
                    Skip GCash details today if you&apos;re launching a free
                    virtual challenge and collecting medal pre-orders later.
                  </span>
                </span>
              </label>
            )}

            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                Organizer GCash QR Image{" "}
                {eventType === "virtual" && freeDigitalOnlyNoGcash
                  ? "(optional)"
                  : "*"}
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-blue-400 hover:border-gcash bg-gcash-soft cursor-pointer text-sm font-semibold text-gcash-dark">
                <Upload className="w-4 h-4" />
                {uploadingField === "gcash"
                  ? "Uploading GCash QR..."
                  : gcashQrUrl
                  ? "GCash QR uploaded (Replace)"
                  : "Upload GCash QR"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleUpload(
                      e.target.files?.[0],
                      "gcash-qr",
                      setGcashQrUrl,
                      "gcash"
                    )
                  }
                  className="sr-only"
                />
              </label>
              {gcashQrUrl && (
                <img
                  src={gcashQrUrl}
                  alt="GCash QR"
                  className="h-32 mx-auto object-contain rounded-xl border border-blue-200 bg-white p-1"
                />
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                GCash Account Name{" "}
                {eventType === "virtual" && freeDigitalOnlyNoGcash
                  ? "(optional)"
                  : "*"}
              </label>
              <input
                type="text"
                required={!(eventType === "virtual" && freeDigitalOnlyNoGcash)}
                value={gcashAccountName}
                onChange={(e) => setGcashAccountName(e.target.value)}
                placeholder="Juan Dela Cruz"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                GCash Mobile Number{" "}
                {eventType === "virtual" && freeDigitalOnlyNoGcash
                  ? "(optional)"
                  : "*"}
              </label>
              <input
                type="text"
                required={!(eventType === "virtual" && freeDigitalOnlyNoGcash)}
                value={gcashNumber}
                onChange={(e) => setGcashNumber(e.target.value)}
                placeholder="0917 000 0000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>

            <div className="sm:col-span-2 pt-3 border-t border-paper-200 space-y-2.5">
              <p className="text-sm font-bold text-slate-900">
                Who pays the web admin fee?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    !organizerAbsorbsAdminFee
                      ? "border-track-500 bg-track-50"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="admin_fee_payer"
                    checked={!organizerAbsorbsAdminFee}
                    onChange={() => setOrganizerAbsorbsAdminFee(false)}
                    className="mt-0.5 accent-track-600"
                  />
                  <span className="text-xs leading-snug text-slate-800">
                    <span className="block font-semibold">
                      Runner pays at checkout (+₱30 flat web fee)
                    </span>
                    <span className="block text-slate-500 mt-0.5">
                      Added as a separate line on the runner&apos;s GCash total.
                    </span>
                  </span>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    organizerAbsorbsAdminFee
                      ? "border-track-500 bg-track-50"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="admin_fee_payer"
                    checked={organizerAbsorbsAdminFee}
                    onChange={() => setOrganizerAbsorbsAdminFee(true)}
                    className="mt-0.5 accent-track-600"
                  />
                  <span className="text-xs leading-snug text-slate-800">
                    <span className="block font-semibold">
                      Organizer absorbs fee (All-in price)
                    </span>
                    <span className="block text-slate-500 mt-0.5">
                      No extra fee shown to runners — only your base race fee.
                    </span>
                  </span>
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                ₱30 flat web fee applies only to approved paid registrations or
                paid physical kit upgrades. Free Digital (₱0) entries are
                exempt.
              </p>
            </div>
          </div>

          {/* Entitlement Images */}
          <div className="pt-3 border-t border-paper-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Singlet, Medal, Finisher Shirt &amp; Logo Assets
                </h3>
                <p className="text-xs text-slate-500">
                  Add photos for your race page gallery and free promo poster/video.
                </p>
                {eventType === "virtual" && (
                  <p className="text-[11px] text-indigo-700 mt-1">
                    Tip: You can upload your custom Canva <strong>E-Bib &amp; E-Certificate</strong> templates directly in your Organizer Dashboard once the event is created.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setEntitlementImages((prev) => [
                    ...prev,
                    { label: "Event Singlet", image_url: "" }
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Asset Photo
              </button>
            </div>

            {entitlementImages.map((item, idx) => (
              <div
                key={`ent-${idx}`}
                className="rounded-xl bg-paper-50 border border-paper-200 p-3 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) =>
                    setEntitlementImages((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, label: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Label (e.g. Singlet, Medal, Logo)"
                  className="sm:w-48 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
                <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-400 bg-white cursor-pointer text-xs font-semibold text-slate-800">
                  <ImagePlus className="w-4 h-4 text-track-700" />
                  {uploadingField === `ent-${idx}`
                    ? "Uploading..."
                    : item.image_url
                    ? "Uploaded (Replace)"
                    : "Upload photo"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      handleUpload(
                        e.target.files?.[0],
                        "entitlements",
                        (url) =>
                          setEntitlementImages((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, image_url: url } : row
                            )
                          ),
                        `ent-${idx}`
                      )
                    }
                    className="sr-only"
                  />
                </label>
                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt={item.label}
                    className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-white"
                  />
                )}
                <button
                  type="button"
                  onClick={() =>
                    setEntitlementImages((prev) =>
                      prev.filter((_, i) => i !== idx)
                    )
                  }
                  aria-label="Remove asset"
                  className="p-2 rounded-lg text-rose-700 hover:bg-rose-100 self-end sm:self-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Categories & Shirt Sizes */}
        <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-xl text-slate-900">
              4. Categories, Prices &amp; Shirt Stock
            </h2>
            <button
              type="button"
              onClick={() =>
                setCategories((prev) => [
                  ...prev,
                  {
                    name: "",
                    distance_label: "21K",
                    early_bird_fee_php: 950,
                    regular_fee_php: 1150,
                    slot_cap: 100,
                    bib_prefix: "21K-",
                    inclusions: "Singlet, Bib, Finisher Medal & Shirt",
                    sort_order: prev.length + 1
                  }
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </button>
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Early Bird Until (optional)
            </label>
            <input
              type="datetime-local"
              value={earlyBirdUntil}
              onChange={(e) => setEarlyBirdUntil(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="space-y-3">
            {categories.map((cat, idx) => (
              <div
                key={`cat-${idx}`}
                className="rounded-xl bg-paper-50 border border-paper-200 p-3.5 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
              >
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={cat.name}
                    onChange={(e) =>
                      setCategories((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, name: e.target.value } : c
                        )
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Distance
                  </label>
                  <input
                    type="text"
                    value={cat.distance_label}
                    onChange={(e) =>
                      setCategories((prev) =>
                        prev.map((c, i) =>
                          i === idx
                            ? { ...c, distance_label: e.target.value }
                            : c
                        )
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Early Bird ₱
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={cat.early_bird_fee_php ?? ""}
                    onChange={(e) =>
                      setCategories((prev) =>
                        prev.map((c, i) =>
                          i === idx
                            ? {
                                ...c,
                                early_bird_fee_php:
                                  e.target.value === ""
                                    ? 0
                                    : Math.max(0, Number(e.target.value) || 0)
                              }
                            : c
                        )
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Regular ₱
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={cat.regular_fee_php ?? ""}
                    onChange={(e) =>
                      setCategories((prev) =>
                        prev.map((c, i) =>
                          i === idx
                            ? {
                                ...c,
                                regular_fee_php:
                                  e.target.value === ""
                                    ? 0
                                    : Math.max(0, Number(e.target.value) || 0)
                              }
                            : c
                        )
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                  />
                </div>
                <div className="flex items-end gap-1.5">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Slots
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="100"
                      value={cat.slot_cap === 0 ? "" : cat.slot_cap}
                      onChange={(e) =>
                        setCategories((prev) =>
                          prev.map((c, i) =>
                            i === idx
                              ? {
                                  ...c,
                                  slot_cap:
                                    e.target.value === ""
                                      ? 0
                                      : Math.max(0, Number(e.target.value) || 0)
                                }
                              : c
                          )
                        )
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                    />
                  </div>
                  {categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCategories((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      aria-label="Remove category"
                      className="p-2 rounded-lg text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 space-y-3">
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-slate-900">
                Shirt Entitlements
              </p>
              <p className="text-xs text-slate-500">
                Most PH races include both a Singlet and Finisher Shirt using
                the same size &amp; stock counts. Toggle either one off if your
                race only includes one.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-paper-50 border border-paper-200 p-3">
                  <input
                    type="checkbox"
                    checked={singletEnabled}
                    onChange={(e) => setSingletEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-track-700"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Include Event Singlet
                    </span>
                    <span className="block text-xs text-slate-500">
                      Shown as a size picker on your registration page.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-paper-50 border border-paper-200 p-3">
                  <input
                    type="checkbox"
                    checked={finisherShirtEnabled}
                    onChange={(e) => setFinisherShirtEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-track-700"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Include Finisher Shirt
                    </span>
                    <span className="block text-xs text-slate-500">
                      Shares the same sizes &amp; stock caps by default.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            {(singletEnabled || finisherShirtEnabled) && (
            <div className="space-y-2">
              {eventType === "virtual" && (
                <p className="text-[11px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-1.5">
                  Optional for virtual runs — digital-only or medal-only tiers
                  are fine (shirt sizes won&apos;t apply unless you offer
                  apparel).
                </p>
              )}
              <p className="text-sm font-semibold text-slate-900">
                {singletEnabled && finisherShirtEnabled
                  ? customFinisherStock
                    ? "Event Singlet Stock Caps"
                    : "Singlet & Finisher Shirt Stock Caps (Same for both)"
                  : singletEnabled
                    ? "Event Singlet Stock Caps"
                    : "Finisher Shirt Stock Caps"}
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {shirtSizes.map((s, idx) => (
                  <div
                    key={s.size_code}
                    className="rounded-xl bg-paper-50 border border-paper-200 p-2.5"
                  >
                    <p className="text-xs font-bold text-slate-900 mb-1">
                      {s.size_code}
                    </p>
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={s.stock_cap === 0 ? "" : s.stock_cap}
                      onChange={(e) =>
                        setShirtSizes((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  stock_cap:
                                    e.target.value === ""
                                      ? 0
                                      : Math.max(0, Number(e.target.value) || 0)
                                }
                              : row
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                    />
                  </div>
                ))}
              </div>

              {(() => {
                const totalSlots = categories.reduce(
                  (sum, c) => sum + Math.max(0, Number(c.slot_cap) || 0),
                  0
                );
                const totalStock = shirtSizes.reduce(
                  (sum, s) => sum + Math.max(0, Number(s.stock_cap) || 0),
                  0
                );
                const diff = totalSlots - totalStock;
                const isShort = diff > 0;
                const isMatched = diff === 0;
                return (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isShort
                        ? "bg-amber-50 border-amber-300 text-amber-950"
                        : isMatched
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : "bg-paper-50 border-paper-200 text-slate-700"
                    }`}
                  >
                    <p className="tabular-nums">
                      Total shirt stock: <strong>{totalStock}</strong> vs.{" "}
                      <strong>{totalSlots}</strong> race slots —{" "}
                      {isShort ? (
                        <span className="font-bold text-amber-800">
                          Short by {diff} {diff === 1 ? "unit" : "units"} (sizes
                          may sell out before slots)
                        </span>
                      ) : isMatched ? (
                        <span className="font-bold text-emerald-700">
                          Matched (zero oversell mismatch)
                        </span>
                      ) : (
                        <span className="font-semibold">
                          +{Math.abs(diff)} extra buffer
                        </span>
                      )}
                    </p>
                    {diff !== 0 && totalSlots > 0 && shirtSizes.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setShirtSizes((prev) =>
                            distributeStockCaps(prev, totalSlots)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 font-bold transition-colors shrink-0"
                      >
                        Auto-match to {totalSlots} slots
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
            )}
          </div>

          <div className="pt-4 border-t border-paper-200 space-y-3">
            {singletEnabled && finisherShirtEnabled && (
              <div className="space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-paper-50 border border-paper-200 p-3">
                  <input
                    type="checkbox"
                    checked={customFinisherStock}
                    onChange={(e) => setCustomFinisherStock(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-track-700"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Use separate stock caps for Finisher Shirt
                    </span>
                    <span className="block text-xs text-slate-500">
                      Leave unchecked to keep Finisher Shirt stock synced with
                      your Singlet stock above.
                    </span>
                  </span>
                </label>

                {customFinisherStock && (
                  <div className="rounded-xl bg-paper-50 border border-paper-200 p-3.5 space-y-2">
                    <p className="text-xs font-bold text-slate-800">
                      Finisher Shirt Stock Caps (optional — blank / 0 =
                      unlimited)
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {shirtSizes.map((s) => (
                        <div key={s.size_code}>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                            {s.size_code}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={
                              finisherShirtStock[s.size_code]
                                ? finisherShirtStock[s.size_code]
                                : ""
                            }
                            placeholder="∞"
                            onChange={(e) => {
                              const val = Math.max(
                                0,
                                Number(e.target.value) || 0
                              );
                              setFinisherShirtStock((prev) => ({
                                ...prev,
                                [s.size_code]: val
                              }));
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Other Entitlements / Apparel (Optional)
                  </p>
                  <p className="text-xs text-slate-500">
                    Track items beyond singlet/shirt like Trucker Cap, Finisher
                    Jacket, or Running Visor.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: "Trucker Cap",
                      optionsText: "Free Size, Black, Navy"
                    },
                    {
                      label: "Finisher Jacket",
                      optionsText: "S, M, L, XL, 2XL"
                    },
                    { label: "Running Visor", optionsText: "Free Size" }
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setCustomApparelItems((prev) => [
                          ...prev,
                          {
                            id: `${preset.label
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36).slice(-3)}`,
                            label: preset.label,
                            optionsText: preset.optionsText,
                            stockText: ""
                          }
                        ])
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-xs font-semibold text-slate-800"
                    >
                      + {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setCustomApparelItems((prev) => [
                        ...prev,
                        {
                          id: `item-${Date.now().toString(36)}`,
                          label: "",
                          optionsText: "Free Size",
                          stockText: ""
                        }
                      ])
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-abyss text-track-300 text-xs font-bold"
                  >
                    + Custom Item
                  </button>
                </div>
              </div>

              {customApparelItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl bg-paper-50 border border-paper-200 p-2.5"
                >
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) =>
                      setCustomApparelItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, label: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Item name (e.g. Trucker Cap)"
                    className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                  <input
                    type="text"
                    value={item.optionsText}
                    onChange={(e) =>
                      setCustomApparelItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, optionsText: e.target.value }
                            : row
                        )
                      )
                    }
                    placeholder="Options (e.g. S, M, L, XL)"
                    className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                  <input
                    type="text"
                    value={item.stockText}
                    onChange={(e) =>
                      setCustomApparelItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, stockText: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Stock (e.g. S:20, M:40)"
                    className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCustomApparelItems((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    aria-label="Remove item"
                    className="sm:col-span-1 p-2 rounded-lg text-rose-600 hover:bg-rose-50 justify-self-end"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Optional Perks & Notes */}
        <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-slate-900">
            5. Optional Perks &amp; Notes
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-2">
              <label className="flex items-start justify-between gap-2 cursor-pointer">
                <span className="text-sm font-semibold text-slate-900 leading-snug">
                  Race-Kit Shipping
                  {eventType === "virtual" && (
                    <span className="block text-[11px] font-medium text-indigo-700">
                      Default ON for Virtual
                    </span>
                  )}
                </span>
                <input
                  type="checkbox"
                  checked={shippingEnabled}
                  onChange={(e) => setShippingEnabled(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-track-700 shrink-0"
                />
              </label>
              {shippingEnabled &&
                (eventType === "virtual" ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-slate-600">
                      Optional 5-Region Shipping Rates (₱)
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["NCR", "Luzon", "Visayas", "Mindanao", "Island"] as const).map(
                        (region) => (
                          <div key={region} className="space-y-0.5">
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                              {region}
                            </label>
                            <div className="relative">
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                ₱
                              </span>
                              <input
                                type="number"
                                min={0}
                                placeholder={
                                  region === "Visayas"
                                    ? "120"
                                    : region === "Mindanao"
                                    ? "130"
                                    : region === "Island"
                                    ? "150"
                                    : "100"
                                }
                                value={regionalShipping[region] ?? ""}
                                onChange={(e) =>
                                  setRegionalShipping((prev) => ({
                                    ...prev,
                                    [region]: e.target.value
                                  }))
                                }
                                className="w-full pl-5 pr-2 py-1 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                              />
                            </div>
                          </div>
                        )
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 leading-snug">
                      Can be fine-tuned anytime in your Organizer Dashboard before launch.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                        ₱
                      </span>
                      <input
                        type="number"
                        min={0}
                        placeholder="150"
                        value={shippingFeePhp === 0 ? "" : shippingFeePhp}
                        onChange={(e) =>
                          setShippingFeePhp(
                            e.target.value === ""
                              ? 0
                              : Math.max(0, Number(e.target.value) || 0)
                          )
                        }
                        className="w-full pl-7 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      Estimated flat shipping fee (regional rates for
                      NCR/Luzon/Visayas/Mindanao/Island can be fine-tuned before
                      launch).
                    </p>
                  </div>
                ))}
              {eventType === "virtual" && (
                <div className="pt-2 border-t border-paper-200 space-y-2">
                  <p className="text-[11px] font-semibold text-indigo-900">
                    Optional Upgrade Kit Pricing (₱)
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                        Medal Only Upgrade Price (₱)
                      </label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                          ₱
                        </span>
                        <input
                          type="number"
                          min={0}
                          placeholder="595"
                          value={medalOnlyPricePhp}
                          onChange={(e) => setMedalOnlyPricePhp(e.target.value)}
                          className="w-full pl-6 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                        Medal + Finisher Shirt Upgrade Price (₱)
                      </label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                          ₱
                        </span>
                        <input
                          type="number"
                          min={0}
                          placeholder="1095"
                          value={medalShirtPricePhp}
                          onChange={(e) => setMedalShirtPricePhp(e.target.value)}
                          className="w-full pl-6 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm font-semibold text-slate-900">
                  Senior / PWD / Student %
                </span>
                <input
                  type="checkbox"
                  checked={discountEnabled}
                  onChange={(e) => setDiscountEnabled(e.target.checked)}
                  className="w-4 h-4 accent-track-700"
                />
              </label>
              {discountEnabled && (
                <input
                  type="number"
                  min={1}
                  max={100}
                  placeholder="20"
                  value={discountPercent === 0 ? "" : discountPercent}
                  onChange={(e) =>
                    setDiscountPercent(
                      e.target.value === ""
                        ? 0
                        : Math.min(100, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                />
              )}
            </div>

            <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm font-semibold text-slate-900">
                  10+1 Bulk Group Promo
                </span>
                <input
                  type="checkbox"
                  checked={bulkPromoEnabled}
                  onChange={(e) => setBulkPromoEnabled(e.target.checked)}
                  className="w-4 h-4 accent-track-700"
                />
              </label>
              {bulkPromoEnabled && (
                <input
                  type="number"
                  min={1}
                  placeholder="10"
                  value={bulkPromoBuyCount === 0 ? "" : bulkPromoBuyCount}
                  onChange={(e) =>
                    setBulkPromoBuyCount(
                      e.target.value === ""
                        ? 0
                        : Math.max(1, Number(e.target.value) || 1)
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Additional Requests or Design Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Colors, theme, sponsors to include on the poster/teaser, or special instructions..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Digital Waiver Text
                </label>
                <p className="text-xs text-slate-500">
                  Auto-tailored with your event name and format ({eventType === "virtual" ? "Virtual Run" : "Regular In-Person"}). Edit freely if you have your own waiver.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWaiverText(buildDefaultWaiver(eventTitle, eventType));
                  setWaiverCustomized(false);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {waiverCustomized ? "Use Default Template" : "Refresh Template"}
              </button>
            </div>
            <textarea
              rows={8}
              value={waiverText}
              onChange={(e) => {
                setWaiverText(e.target.value);
                setWaiverCustomized(true);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm leading-relaxed"
            />
          </div>
        </section>

        {/* 6. Organizer Terms & Billing Agreement */}
        <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-track-700" />
            <h2 className="font-display font-bold text-xl text-slate-900">
              6. Organizer Terms &amp; Billing Agreement
            </h2>
          </div>

          <div className="max-h-44 overflow-y-auto rounded-xl bg-paper-50 border border-paper-200 p-4 text-xs sm:text-sm text-slate-700 space-y-2 leading-relaxed">
            <p>
              <strong>1. Platform Fee &amp; Billing:</strong> GenX-Racereg charges{" "}
              <strong>₱30 per approved runner</strong> (₱0 upfront setup; pending or rejected entries are not billed).{" "}
              <strong>Free Digital (₱0) virtual run entries are exempt</strong> — the ₱30 flat web fee applies only to approved paid registrations or paid physical kit upgrades. Invoices are settled weekly or per milestone within 48 hours of billing notice.
            </p>
            <p>
              <strong>2. Direct GCash &amp; Organizer Responsibility:</strong> All registration payments go directly to the organizer&apos;s GCash account. The organizer is solely responsible for event permits, safety, prizes, singlets/medals, shipping, and refunds. GEN-X RUNNING acts strictly as the registration software provider.
            </p>
            <p>
              <strong>3. Account &amp; Page Control:</strong> GEN-X RUNNING reserves the right to pause the registration link or suspend organizer portal access for overdue invoices or suspected fraudulent activity.
            </p>
            <p>
              <strong>4. Payment Accuracy &amp; Refund Policy:</strong> Runners must confirm the organizer&apos;s GCash account name and number before paying. The organizer is responsible for providing correct GCash details and a clear refund, cancellation and postponement policy. GEN-X RUNNING is not liable for payments sent to a wrong account or for refunds.
            </p>
            <p>
              <strong>5. Data Privacy (RA 10173):</strong> The organizer is the personal information controller for runner data and must use it only for the event. See our <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">Privacy Notice</a> and <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline">Terms of Use</a>.
            </p>
            <p>
              <strong>6. Electronic Acceptance (RA 8792):</strong> Checking the box below constitutes a binding electronic agreement under the Philippine Electronic Commerce Act (RA 8792).
            </p>
          </div>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={agreementAccepted}
              onChange={(e) => handleAgreementChange(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-track-700 focus:ring-track-600"
            />
            <span className="text-sm text-slate-800">
              I confirm that I am an authorized representative of this event and agree to the <strong>₱30/approved runner billing terms</strong> and Organizer Service Agreement above.
            </span>
          </label>

          {agreementAccepted && agreementAcceptedAt && (
            <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Agreement timestamp recorded: {formatTimestamp(agreementAcceptedAt)}
            </p>
          )}
        </section>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
            {error}
          </div>
        )}

        <label className="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-300 p-4 cursor-pointer">
          <input
            type="checkbox"
            required
            checked={organizerConfirmed}
            onChange={(e) => setOrganizerConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-700 focus:ring-amber-600 shrink-0"
          />
          <span className="text-sm font-semibold text-amber-950 leading-snug">
            I confirm I am a race organizer / event admin submitting a new event to be hosted on GenX-Racereg (not registering as an individual runner).
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <a
            href="https://www.facebook.com/GenXRunning/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gcash-dark hover:underline"
          >
            <MessageCircle className="w-4 h-4" />
            Prefer Messenger? Send assets to GenX-Racereg Support
          </a>

          <button
            type="submit"
            disabled={submitting || Boolean(uploadingField) || !organizerConfirmed}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-bold text-sm sm:text-base transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting
              ? "Submitting & Creating Draft..."
              : "Submit Race Details & Assets"}
          </button>
        </div>
      </form>
    </div>
  );
}
