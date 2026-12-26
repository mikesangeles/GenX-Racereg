"use client";

import { Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { ResultsManager } from "@/components/ResultsManager";
import { uploadEventAsset, upsertEventWithConfig } from "@/lib/data-service";
import {
  formatPhp,
  fromDateTimeLocalInputValue,
  slugify,
  toDateTimeLocalInputValue
} from "@/lib/format";
import {
  distributeStockCaps,
  formatStockCapsText,
  parseStockCapsText
} from "@/lib/types";
import type {
  CustomApparelItem,
  EntitlementImage,
  EventType,
  PhotoLink,
  EventStatus,
  EventWithConfig,
  ShippingRatesMap,
  UpsertCategoryInput,
  UpsertShirtSizeInput,
  VirtualMode
} from "@/lib/types";
import {
  DEFAULT_SHIPPING_RATES,
  SHIPPING_REGIONS,
  normalizeShippingRates
} from "@/lib/virtual";
import { buildDefaultWaiver } from "@/lib/waiver";

interface EventEditorFormProps {
  initialEvent?: EventWithConfig | null;
  onSaved: (saved: EventWithConfig) => void;
  onCancel: () => void;
}

function defaultCategories(): UpsertCategoryInput[] {
  return [
    {
      name: "3K Fun Run",
      distance_label: "3K",
      early_bird_fee_php: 550,
      regular_fee_php: 650,
      slot_cap: 120,
      bib_prefix: "3K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt",
      sort_order: 1
    },
    {
      name: "5K Challenge",
      distance_label: "5K",
      early_bird_fee_php: 750,
      regular_fee_php: 850,
      slot_cap: 200,
      bib_prefix: "5K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt, Loot Bag",
      sort_order: 2
    },
    {
      name: "10K Distance",
      distance_label: "10K",
      early_bird_fee_php: 950,
      regular_fee_php: 1100,
      slot_cap: 150,
      bib_prefix: "10K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt",
      sort_order: 3
    }
  ];
}

function defaultShirts(): UpsertShirtSizeInput[] {
  return [
    { size_code: "XS", size_label: "Extra Small (36\" chest)", stock_cap: 35, sort_order: 1 },
    { size_code: "S", size_label: "Small (38\" chest)", stock_cap: 95, sort_order: 2 },
    { size_code: "M", size_label: "Medium (40\" chest)", stock_cap: 140, sort_order: 3 },
    { size_code: "L", size_label: "Large (42\" chest)", stock_cap: 115, sort_order: 4 },
    { size_code: "XL", size_label: "Extra Large (44\" chest)", stock_cap: 60, sort_order: 5 },
    { size_code: "2XL", size_label: "2X Large", stock_cap: 25, sort_order: 6 }
  ];
}

export function EventEditorForm({
  initialEvent,
  onSaved,
  onCancel
}: EventEditorFormProps) {
  const isEditing = Boolean(initialEvent?.id);

  const [title, setTitle] = useState(initialEvent?.title ?? "");
  const [slug, setSlug] = useState(initialEvent?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(isEditing);
  const [status, setStatus] = useState<EventStatus>(
    initialEvent?.status ?? "published"
  );
  const [subtitle, setSubtitle] = useState(initialEvent?.subtitle ?? "");
  const [description, setDescription] = useState(
    initialEvent?.description ?? ""
  );
  const [eventDate, setEventDate] = useState(
    toDateTimeLocalInputValue(
      initialEvent?.event_date ??
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    )
  );
  const [gunStartNote, setGunStartNote] = useState(
    initialEvent?.gun_start_note ?? "Assembly 4:30 AM, Gun Start 5:30 AM"
  );
  const [venue, setVenue] = useState(initialEvent?.venue ?? "");
  const [city, setCity] = useState(initialEvent?.city ?? "");
  const [organizerName, setOrganizerName] = useState(
    initialEvent?.organizer_name ?? ""
  );
  const [organizerContact, setOrganizerContact] = useState(
    initialEvent?.organizer_contact ?? ""
  );
  const [posterUrl, setPosterUrl] = useState(
    initialEvent?.poster_url ?? "/images/event-tagaytay-sunrise.jpg"
  );
  const [entitlementImages, setEntitlementImages] = useState<
    EntitlementImage[]
  >(initialEvent?.entitlement_images ?? []);

  const [gcashAccountName, setGcashAccountName] = useState(
    initialEvent?.gcash_account_name ?? ""
  );
  const [gcashNumber, setGcashNumber] = useState(
    initialEvent?.gcash_number ?? ""
  );
  const [gcashQrUrl, setGcashQrUrl] = useState(
    initialEvent?.gcash_qr_url ?? ""
  );
  const [adminFeePhp, setAdminFeePhp] = useState(
    initialEvent?.admin_fee_php ?? 30
  );
  const [organizerAbsorbsAdminFee, setOrganizerAbsorbsAdminFee] = useState(
    Boolean(initialEvent?.organizer_absorbs_admin_fee)
  );
  const [referralPartnerName, setReferralPartnerName] = useState(
    initialEvent?.referral_partner_name ?? ""
  );
  const [referralCommissionPhp, setReferralCommissionPhp] = useState(
    initialEvent?.referral_commission_php ?? 0
  );
  const [earlyBirdUntil, setEarlyBirdUntil] = useState(
    toDateTimeLocalInputValue(initialEvent?.early_bird_until ?? null)
  );
  const [shippingEnabled, setShippingEnabled] = useState(
    initialEvent?.shipping_enabled ?? false
  );
  const [shippingFeePhp, setShippingFeePhp] = useState(
    initialEvent?.shipping_fee_php ?? 150
  );
  const [discountEnabled, setDiscountEnabled] = useState(
    initialEvent?.discount_enabled ?? false
  );
  const [discountPercent, setDiscountPercent] = useState(
    initialEvent?.discount_percent ?? 20
  );
  const [bulkPromoEnabled, setBulkPromoEnabled] = useState(
    initialEvent?.bulk_promo_enabled ?? false
  );
  const [bulkPromoBuyCount, setBulkPromoBuyCount] = useState(
    initialEvent?.bulk_promo_buy_count ?? 10
  );
  const [refundPolicy, setRefundPolicy] = useState(
    initialEvent?.refund_policy ?? ""
  );
  const [eventType, setEventType] = useState<EventType>(
    initialEvent?.event_type === "virtual" ? "virtual" : "regular"
  );
  const [virtualMode, setVirtualMode] = useState<VirtualMode>(
    initialEvent?.virtual_mode ?? "cumulative"
  );
  const [challengeStartDate, setChallengeStartDate] = useState(
    toDateTimeLocalInputValue(initialEvent?.challenge_start_date ?? null)
  );
  const [challengeEndDate, setChallengeEndDate] = useState(
    toDateTimeLocalInputValue(initialEvent?.challenge_end_date ?? null)
  );
  const [submissionGraceDays, setSubmissionGraceDays] = useState(
    initialEvent?.submission_grace_days ?? 3
  );
  const [allowFreeDigitalTier, setAllowFreeDigitalTier] = useState(
    initialEvent?.allow_free_digital_tier !== false
  );
  const [upgradePreorderOpenAt, setUpgradePreorderOpenAt] = useState(
    toDateTimeLocalInputValue(initialEvent?.upgrade_preorder_open_at ?? null)
  );
  const [upgradePreorderCloseAt, setUpgradePreorderCloseAt] = useState(
    toDateTimeLocalInputValue(initialEvent?.upgrade_preorder_close_at ?? null)
  );
  const [engravingCutoffAt, setEngravingCutoffAt] = useState(
    toDateTimeLocalInputValue(initialEvent?.engraving_cutoff_at ?? null)
  );
  const [shippingRates, setShippingRates] = useState<ShippingRatesMap>(() =>
    normalizeShippingRates(initialEvent?.shipping_rates_json ?? DEFAULT_SHIPPING_RATES)
  );
  const [noCompletionNoReward, setNoCompletionNoReward] = useState(
    initialEvent?.no_completion_no_reward !== false
  );
  const [medalOnlyPricePhp, setMedalOnlyPricePhp] = useState(
    initialEvent?.medal_only_price_php ?? 595
  );
  const [medalShirtPricePhp, setMedalShirtPricePhp] = useState(
    initialEvent?.medal_shirt_price_php ?? 1095
  );
  const [singletEnabled, setSingletEnabled] = useState<boolean>(
    initialEvent?.singlet_enabled !== false
  );
  const [finisherShirtEnabled, setFinisherShirtEnabled] = useState<boolean>(
    initialEvent?.finisher_shirt_enabled !== false
  );
  const [customFinisherStock, setCustomFinisherStock] = useState<boolean>(() =>
    Object.values(initialEvent?.finisher_shirt_stock ?? {}).some((v) => v > 0)
  );
  const [finisherShirtStock, setFinisherShirtStock] = useState<
    Record<string, number>
  >(() => initialEvent?.finisher_shirt_stock ?? {});
  const [customApparelItems, setCustomApparelItems] = useState<
    Array<{ id: string; label: string; optionsText: string; stockText: string }>
  >(() =>
    (initialEvent?.custom_apparel_items ?? []).map((item) => ({
      id: item.id,
      label: item.label,
      optionsText: item.options.join(", "),
      stockText: formatStockCapsText(item.stock_caps)
    }))
  );
  const [waiverCustomized, setWaiverCustomized] = useState(() =>
    Boolean(initialEvent?.waiver_text?.trim())
  );
  const [waiverText, setWaiverText] = useState(
    () =>
      initialEvent?.waiver_text?.trim() ||
      buildDefaultWaiver(initialEvent?.title, initialEvent?.event_type ?? "regular")
  );

  const [categories, setCategories] = useState<UpsertCategoryInput[]>(
    initialEvent?.categories.map((c, idx) => ({
      id: c.id,
      name: c.name,
      distance_label: c.distance_label,
      early_bird_fee_php: c.early_bird_fee_php,
      regular_fee_php: c.regular_fee_php,
      slot_cap: c.slot_cap,
      bib_prefix: c.bib_prefix,
      inclusions: c.inclusions,
      sort_order: idx + 1
    })) ?? defaultCategories()
  );

  const [shirtSizes, setShirtSizes] = useState<UpsertShirtSizeInput[]>(
    initialEvent?.shirt_sizes.map((s, idx) => ({
      id: s.id,
      size_code: s.size_code,
      size_label: s.size_label,
      stock_cap: s.stock_cap,
      sort_order: idx + 1
    })) ?? defaultShirts()
  );

  const [uploadingAsset, setUploadingAsset] = useState<"" | "poster" | "qr">("");
  const [photoLinks, setPhotoLinks] = useState<PhotoLink[]>(
    initialEvent?.photo_links ?? []
  );
  const [uploadingLogoIdx, setUploadingLogoIdx] = useState<number | null>(null);
  const [uploadingEntitlementIdx, setUploadingEntitlementIdx] = useState<
    number | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugify(val));
    }
    if (!waiverCustomized) {
      setWaiverText(buildDefaultWaiver(val, eventType));
    }
  };

  const handleAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    folder: "posters" | "gcash-qr"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingAsset(folder === "posters" ? "poster" : "qr");
    try {
      const url = await uploadEventAsset(file, folder);
      if (folder === "posters") {
        setPosterUrl(url);
      } else {
        setGcashQrUrl(url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingAsset("");
    }
  };

  const handleEntitlementUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    idx: number
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploadingEntitlementIdx(idx);
    try {
      const url = await uploadEventAsset(file, "entitlements");
      setEntitlementImages((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, image_url: url } : item))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Entitlement image upload failed."
      );
    } finally {
      setUploadingEntitlementIdx(null);
    }
  };

  const handlePhotoLogoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    idx: number
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploadingLogoIdx(idx);
    try {
      const url = await uploadEventAsset(file, "entitlements");
      setPhotoLinks((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, logo_url: url } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setUploadingLogoIdx(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanSlug = slugify(slug);
    if (!cleanSlug) {
      setError("Please enter a valid lowercase URL slug.");
      return;
    }
    if (categories.length === 0) {
      setError("Add at least one race distance category.");
      return;
    }
    if ((singletEnabled || finisherShirtEnabled) && shirtSizes.length === 0) {
      setError("Add at least one singlet/shirt size.");
      return;
    }

    setSaving(true);
    try {
      const effectiveEventDate =
        eventType === "virtual"
          ? fromDateTimeLocalInputValue(challengeEndDate) ||
            fromDateTimeLocalInputValue(eventDate) ||
            new Date().toISOString()
          : fromDateTimeLocalInputValue(eventDate) || new Date().toISOString();

      const saved = await upsertEventWithConfig({
        id: initialEvent?.id,
        slug: cleanSlug,
        title: title.trim(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        event_date: effectiveEventDate,
        gun_start_note: gunStartNote.trim(),
        venue: venue.trim(),
        city: city.trim(),
        organizer_name: organizerName.trim(),
        organizer_contact: organizerContact.trim(),
        poster_url: posterUrl.trim(),
        entitlement_images: entitlementImages
          .map((item) => ({
            label: item.label.trim() || "Race Entitlement",
            image_url: item.image_url.trim()
          }))
          .filter((item) => Boolean(item.image_url)),
        gcash_account_name: gcashAccountName.trim(),
        gcash_number: gcashNumber.trim(),
        gcash_qr_url: gcashQrUrl.trim(),
        admin_fee_php: Math.max(0, Number(adminFeePhp) || 0),
        organizer_absorbs_admin_fee: organizerAbsorbsAdminFee,
        referral_partner_name: referralPartnerName.trim(),
        referral_commission_php: Math.max(
          0,
          Number(referralCommissionPhp) || 0
        ),
        early_bird_until: fromDateTimeLocalInputValue(earlyBirdUntil),
        shipping_enabled: shippingEnabled,
        shipping_fee_php: Math.max(0, Number(shippingFeePhp) || 0),
        discount_enabled: discountEnabled,
        discount_percent: Math.min(100, Math.max(0, Number(discountPercent) || 0)),
        bulk_promo_enabled: bulkPromoEnabled,
        bulk_promo_buy_count: Math.max(1, Number(bulkPromoBuyCount) || 10),
        waiver_text: waiverText.trim() || buildDefaultWaiver(title, eventType),
        photo_links: photoLinks.filter((p) => p.url.trim()),
        refund_policy: refundPolicy.trim(),
        event_type: eventType,
        virtual_mode: virtualMode,
        challenge_start_date: fromDateTimeLocalInputValue(challengeStartDate),
        challenge_end_date: fromDateTimeLocalInputValue(challengeEndDate),
        submission_grace_days: Math.max(0, Number(submissionGraceDays) || 0),
        allow_free_digital_tier: allowFreeDigitalTier,
        upgrade_preorder_open_at: fromDateTimeLocalInputValue(upgradePreorderOpenAt),
        upgrade_preorder_close_at: fromDateTimeLocalInputValue(upgradePreorderCloseAt),
        engraving_cutoff_at: fromDateTimeLocalInputValue(engravingCutoffAt),
        shipping_rates_json: shippingRates,
        no_completion_no_reward: noCompletionNoReward,
        medal_only_price_php: Math.max(0, Number(medalOnlyPricePhp) || 0),
        medal_shirt_price_php: Math.max(0, Number(medalShirtPricePhp) || 0),
        singlet_enabled: singletEnabled,
        finisher_shirt_enabled: finisherShirtEnabled,
        finisher_shirt_stock:
          singletEnabled && finisherShirtEnabled && customFinisherStock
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
              .map((o) => o.trim())
              .filter(Boolean),
            stock_caps: parseStockCapsText(item.stockText)
          })) as CustomApparelItem[],
        status,
        categories: categories.map((c, idx) => ({
          ...c,
          sort_order: idx + 1
        })),
        shirt_sizes:
          singletEnabled || finisherShirtEnabled
            ? shirtSizes.map((s, idx) => ({
                ...s,
                sort_order: idx + 1
              }))
            : []
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save event.");
    } finally {
      setSaving(false);
    }
  };

  const shirtsEnabled = singletEnabled || finisherShirtEnabled;
  const allCategoriesFree =
    categories.length > 0 &&
    categories.every(
      (c) =>
        (Number(c.early_bird_fee_php) || 0) === 0 &&
        (Number(c.regular_fee_php) || 0) === 0
    );
  const gcashRequired = !(
    eventType === "virtual" &&
    (allowFreeDigitalTier || allCategoriesFree)
  );

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-7 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-paper-200">
        <div>
          <h2 className="font-display font-bold text-3xl text-slate-900">
            {isEditing ? `Edit Event: ${initialEvent?.title}` : "Create New Race Event (5-Minute Concierge Setup)"}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Creates the public page at <span className="font-semibold">/r/{slug || "event-slug"}</span> with live caps and direct GCash checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-sm font-semibold transition-colors duration-150"
        >
          Cancel
        </button>
      </div>

      {/* Event Format Toggle at VERY TOP */}
      <div className="rounded-2xl bg-paper-50 border border-paper-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Event Format (Regular vs. Virtual Run)
            </p>
            <p className="text-xs text-slate-500">
              Choose the event type first so fields, dates, and shirt options adjust automatically.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-white border border-paper-200">
            <button
              type="button"
              onClick={() => {
                setEventType("regular");
                if (venue.trim() === "Anywhere (Virtual Run)") setVenue("");
                if (city.trim() === "Nationwide, Philippines") setCity("");
                if (!gunStartNote.trim()) {
                  setGunStartNote("Assembly 4:30 AM, Gun Start 5:30 AM");
                }
                if (!waiverCustomized) {
                  setWaiverText(buildDefaultWaiver(title, "regular"));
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
                if (gunStartNote.trim() === "Assembly 4:30 AM, Gun Start 5:30 AM") {
                  setGunStartNote("");
                }
                setSingletEnabled(false);
                setFinisherShirtEnabled(false);
                if (!waiverCustomized) {
                  setWaiverText(buildDefaultWaiver(title, "virtual"));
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

        {eventType === "virtual" && (
          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-4">
            <p className="text-sm font-bold text-indigo-950">
              Virtual Run Settings
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Virtual Mode
                </label>
                <select
                  value={virtualMode}
                  onChange={(e) => setVirtualMode(e.target.value as VirtualMode)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="cumulative">Cumulative KM</option>
                  <option value="single">Single Run</option>
                  <option value="both">Both (Single or Cumulative)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Challenge Start Date
                </label>
                <input
                  type="datetime-local"
                  value={challengeStartDate}
                  onChange={(e) => setChallengeStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Challenge End Date *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={challengeEndDate || eventDate}
                  onChange={(e) => {
                    setChallengeEndDate(e.target.value);
                    setEventDate(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Submission Grace Days
                </label>
                <input
                  type="number"
                  min={0}
                  value={submissionGraceDays}
                  onChange={(e) =>
                    setSubmissionGraceDays(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pre-order Opens At (optional)
                </label>
                <input
                  type="datetime-local"
                  value={upgradePreorderOpenAt}
                  onChange={(e) => setUpgradePreorderOpenAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Set a future date to keep GCash details saved while hiding payments on /pass until pre-orders open.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Upgrade Pre-order Cutoff
                </label>
                <input
                  type="datetime-local"
                  value={upgradePreorderCloseAt}
                  onChange={(e) => setUpgradePreorderCloseAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Engraving Name Cutoff
                </label>
                <input
                  type="datetime-local"
                  value={engravingCutoffAt}
                  onChange={(e) => setEngravingCutoffAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Medal Only Upgrade Price (₱)
                </label>
                <input
                  type="number"
                  min={0}
                  value={medalOnlyPricePhp}
                  onChange={(e) =>
                    setMedalOnlyPricePhp(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Medal + Shirt Upgrade Price (₱)
                </label>
                <input
                  type="number"
                  min={0}
                  value={medalShirtPricePhp}
                  onChange={(e) =>
                    setMedalShirtPricePhp(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">
                Regional Shipping Rates (₱)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {SHIPPING_REGIONS.map((region) => (
                  <div key={region}>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      {region}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={shippingRates[region] ?? DEFAULT_SHIPPING_RATES[region]}
                      onChange={(e) =>
                        setShippingRates((prev) => ({
                          ...prev,
                          [region]: Math.max(0, Number(e.target.value) || 0)
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowFreeDigitalTier}
                  onChange={(e) => setAllowFreeDigitalTier(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                />
                Allow Free Digital Tier (₱0 auto-approved)
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noCompletionNoReward}
                  onChange={(e) => setNoCompletionNoReward(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                />
                No Completion, No Reward
              </label>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Event Title *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="e.g. Subic Bay Coastal Run 2026"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Public Event Slug (/r/[slug]) *
          </label>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            placeholder="subic-bay-coastal-run-2026"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Event Status *
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as EventStatus)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="published">Published (Accepting registrations)</option>
            <option value="closed">Closed (Visible in list; registration stopped)</option>
            <option value="archived">Archived (Hidden; keep data for recurring races)</option>
            <option value="draft">Draft (Hidden from public list)</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Tagline / Subtitle
          </label>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Short 1-line event highlight"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="sm:col-span-2 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-medium text-slate-700">
              Description &amp; Race Details
            </label>
            <span className="text-xs text-slate-500 tabular-nums">
              {description.length.toLocaleString()} characters · No character limit (line breaks supported)
            </span>
          </div>
          <textarea
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              eventType === "virtual"
                ? "Share challenge rules, accepted tracking apps (Strava, Garmin, NRC, treadmill), proof submission guidelines, and shipping/medal timelines."
                : "Include gun start times, assembly area, route highlights, kit claiming schedule, etc."
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        {eventType !== "virtual" && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Race Date &amp; Time *
            </label>
            <input
              type="datetime-local"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Early Bird Cutoff (optional)
          </label>
          <input
            type="datetime-local"
            value={earlyBirdUntil}
            onChange={(e) => setEarlyBirdUntil(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            {eventType === "virtual"
              ? "Platform / Location *"
              : "Venue / Starting Area *"}
          </label>
          <input
            type="text"
            required
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder={
              eventType === "virtual"
                ? "e.g. Anywhere (Virtual Run)"
                : "e.g. Vermosa Sports Hub"
            }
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
            placeholder={
              eventType === "virtual"
                ? "e.g. Nationwide, Philippines"
                : "e.g. Imus, Cavite"
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            {eventType === "virtual"
              ? "Tracking / Proof Submission Note"
              : "Gun Start Schedule Note"}
          </label>
          <input
            type="text"
            value={gunStartNote}
            onChange={(e) => setGunStartNote(e.target.value)}
            placeholder={
              eventType === "virtual"
                ? "e.g. Run or walk anywhere · Submit Strava, Garmin, NRC, or treadmill proof"
                : "e.g. Assembly 4:30 AM, Gun Start 5:30 AM"
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Organizer Name *
          </label>
          <input
            type="text"
            required
            value={organizerName}
            onChange={(e) => setOrganizerName(e.target.value)}
            placeholder="Cavite Running Club"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Organizer Contact (FB / Mobile)
          </label>
          <input
            type="text"
            value={organizerContact}
            onChange={(e) => setOrganizerContact(e.target.value)}
            placeholder="fb.com/Page · 0917..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="sm:col-span-2 space-y-2">
          <label className="block text-sm font-medium text-slate-700">
            Event Poster Image URL or Upload
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={posterUrl}
              onChange={(e) => setPosterUrl(e.target.value)}
              placeholder="/images/event-tagaytay-sunrise.jpg"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-sm font-semibold cursor-pointer shrink-0">
              <Upload className="w-4 h-4" />
              {uploadingAsset === "poster" ? "Uploading..." : "Upload poster"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleAssetUpload(e, "posters")}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="sm:col-span-2 space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Race Entitlements Gallery (Singlet, Finisher Shirt, Medal, Trophy, etc.)
              </label>
              <p className="text-xs text-slate-500">
                Runners can click any entitlement image on the race page to view and zoom in.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEntitlementImages((prev) => [
                  ...prev,
                  { label: "Event Singlet", image_url: "" }
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Entitlement Image
            </button>
          </div>

          {entitlementImages.length > 0 && (
            <div className="space-y-3">
              {entitlementImages.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-paper-200 bg-paper-50 p-3 flex flex-col sm:flex-row gap-3 items-start sm:items-center"
                >
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.label || "Entitlement preview"}
                      className="w-16 h-16 rounded-lg object-cover border border-paper-200 bg-white shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-[11px] text-slate-400 shrink-0">
                      No image
                    </div>
                  )}

                  <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                      placeholder="e.g. Event Singlet, Finisher Medal, Trophy"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={item.image_url}
                        onChange={(e) =>
                          setEntitlementImages((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, image_url: e.target.value }
                                : row
                            )
                          )
                        }
                        placeholder="Image URL or upload"
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                      />
                      <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-paper-100 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingEntitlementIdx === idx ? "..." : "Upload"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleEntitlementUpload(e, idx)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setEntitlementImages((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    aria-label="Remove entitlement image"
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors duration-150 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-paper-200 space-y-4">
        <h3 className="font-display font-bold text-2xl text-slate-900">
          Direct-to-Organizer GCash &amp; Web Admin Fee
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Organizer GCash Account Name{" "}
              {gcashRequired ? "*" : "(optional for ₱0 virtual)"}
            </label>
            <input
              type="text"
              required={gcashRequired}
              value={gcashAccountName}
              onChange={(e) => setGcashAccountName(e.target.value)}
              placeholder="Juan Dela Cruz"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Organizer GCash Number{" "}
              {gcashRequired ? "*" : "(optional for ₱0 virtual)"}
            </label>
            <input
              type="text"
              required={gcashRequired}
              value={gcashNumber}
              onChange={(e) => setGcashNumber(e.target.value)}
              placeholder="0917 000 0000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Web Admin Fee per Runner (₱) *
            </label>
            <input
              type="number"
              min={0}
              required
              placeholder="0"
              value={adminFeePhp ?? ""}
              onChange={(e) =>
                setAdminFeePhp(
                  e.target.value === ""
                    ? 0
                    : Math.max(0, Number(e.target.value) || 0)
                )
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 space-y-2">
            <p className="text-sm font-medium text-slate-700">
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
                  name="editor_admin_fee_payer"
                  checked={!organizerAbsorbsAdminFee}
                  onChange={() => setOrganizerAbsorbsAdminFee(false)}
                  className="mt-0.5 accent-track-600"
                />
                <span className="text-xs leading-snug text-slate-800">
                  <span className="block font-semibold">
                    Pass-through (Runner pays +{formatPhp(adminFeePhp || 0)})
                  </span>
                  <span className="block text-slate-500 mt-0.5">
                    Added on top of the race fee at checkout.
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
                  name="editor_admin_fee_payer"
                  checked={organizerAbsorbsAdminFee}
                  onChange={() => setOrganizerAbsorbsAdminFee(true)}
                  className="mt-0.5 accent-track-600"
                />
                <span className="text-xs leading-snug text-slate-800">
                  <span className="block font-semibold">
                    All-in (Organizer absorbs fee)
                  </span>
                  <span className="block text-slate-500 mt-0.5">
                    Runners see no extra web fee; organizer is still billed{" "}
                    {formatPhp(adminFeePhp || 0)}/approved runner.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Referral Partner (optional)
            </label>
            <input
              type="text"
              value={referralPartnerName}
              onChange={(e) => setReferralPartnerName(e.target.value)}
              placeholder="e.g. Bicolano Runner / Partner Name"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Partner Commission / Runner (₱)
            </label>
            <input
              type="number"
              min={0}
              step="0.5"
              placeholder="0"
              value={referralCommissionPhp === 0 ? "" : referralCommissionPhp}
              onChange={(e) =>
                setReferralCommissionPhp(
                  e.target.value === ""
                    ? 0
                    : Math.max(0, Number(e.target.value) || 0)
                )
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
            />
          </div>

          <div className="sm:col-span-3 space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              Organizer GCash QR Image URL or Upload (optional, auto-generates if blank in Demo)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={gcashQrUrl}
                onChange={(e) => setGcashQrUrl(e.target.value)}
                placeholder="https://... or upload GCash InstaPay QR"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-sm font-semibold cursor-pointer shrink-0">
                <Upload className="w-4 h-4" />
                {uploadingAsset === "qr" ? "Uploading..." : "Upload GCash QR"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleAssetUpload(e, "gcash-qr")}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-paper-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-2xl text-slate-900">
            Race Categories &amp; Slot Caps
          </h3>
          <button
            type="button"
            onClick={() =>
              setCategories((prev) => [
                ...prev,
                {
                  name: "New Distance",
                  distance_label: "10K",
                  early_bird_fee_php: 800,
                  regular_fee_php: 950,
                  slot_cap: 100,
                  bib_prefix: "10K",
                  inclusions: "Event Singlet, Race Bib, Finisher Medal",
                  sort_order: prev.length + 1
                }
              ])
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-semibold transition-colors duration-150"
          >
            <Plus className="w-4 h-4" />
            Add category
          </button>
        </div>

        <div className="space-y-3">
          {categories.map((cat, idx) => (
            <div
              key={cat.id ?? `new-cat-${idx}`}
              className="rounded-xl bg-paper-50 border border-paper-200 p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  required
                  value={cat.name}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Distance
                </label>
                <input
                  type="text"
                  required
                  value={cat.distance_label}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, distance_label: e.target.value }
                          : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Early Bird (₱)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="0"
                  value={cat.early_bird_fee_php ?? ""}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              early_bird_fee_php:
                                e.target.value === ""
                                  ? 0
                                  : Math.max(0, Number(e.target.value) || 0)
                            }
                          : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Regular (₱)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="0"
                  value={cat.regular_fee_php ?? ""}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              regular_fee_php:
                                e.target.value === ""
                                  ? 0
                                  : Math.max(0, Number(e.target.value) || 0)
                            }
                          : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Slot Cap
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="100"
                  value={cat.slot_cap === 0 ? "" : cat.slot_cap}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              slot_cap:
                                e.target.value === ""
                                  ? 0
                                  : Math.max(0, Number(e.target.value) || 0)
                            }
                          : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Bib Prefix
                </label>
                <input
                  type="text"
                  value={cat.bib_prefix}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, bib_prefix: e.target.value }
                          : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Race Kit Inclusions
                </label>
                <input
                  type="text"
                  value={cat.inclusions}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, inclusions: e.target.value }
                          : item
                      )
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setCategories((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove category"
                  className="p-2 rounded-lg text-rose-700 hover:bg-rose-100 transition-colors duration-150"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-4 border-t border-paper-200 space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-2xl text-slate-900">
              {singletEnabled && finisherShirtEnabled
                ? customFinisherStock
                  ? "Event Singlet Size Stock Caps"
                  : "Singlet & Finisher Shirt Stock Caps"
                : singletEnabled
                  ? "Event Singlet Size Stock Caps"
                  : "Finisher Shirt Size Stock Caps"}
            </h3>
            <button
              type="button"
              onClick={() =>
                setShirtSizes((prev) => [
                  ...prev,
                  {
                    size_code: "3XL",
                    size_label: "3XL (48\" chest)",
                    stock_cap: 15,
                    sort_order: prev.length + 1
                  }
                ])
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-semibold transition-colors duration-150"
            >
              <Plus className="w-4 h-4" />
              Add size
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Most PH races include both a Singlet and Finisher Shirt using the
            same size &amp; stock counts. Toggle either one off if your race
            only includes one.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-paper-50 border border-paper-200 p-3">
              <input
                type="checkbox"
                checked={singletEnabled}
                onChange={(e) => setSingletEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-track-700"
              />
              <span>
                <span className="block text-sm font-bold text-slate-900">
                  Include Event Singlet
                </span>
                <span className="block text-xs text-slate-500">
                  Shows a Singlet size picker on the registration form.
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
                <span className="block text-sm font-bold text-slate-900">
                  Include Finisher Shirt
                </span>
                <span className="block text-xs text-slate-500">
                  Shares the same sizes &amp; stock caps by default.
                </span>
              </span>
            </label>
          </div>
        </div>

        {!shirtsEnabled ? (
          <div className="rounded-xl bg-paper-50 border border-paper-200 px-4 py-3 text-xs text-slate-600">
            No shirt sizes required — both Singlet and Finisher Shirt are turned
            off (ideal for Digital-Only or Medal-Only virtual runs). Re-check
            either box above to manage shirt size stock caps.
          </div>
        ) : (
        <>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {shirtSizes.map((s, idx) => (
            <div
              key={s.id ?? `new-shirt-${idx}`}
              className="rounded-xl bg-paper-50 border border-paper-200 p-3 flex items-end gap-2"
            >
              <div className="w-20">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Code
                </label>
                <input
                  type="text"
                  required={shirtsEnabled}
                  value={s.size_code}
                  onChange={(e) =>
                    setShirtSizes((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, size_code: e.target.value }
                          : item
                      )
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Label
                </label>
                <input
                  type="text"
                  required={shirtsEnabled}
                  value={s.size_label}
                  onChange={(e) =>
                    setShirtSizes((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, size_label: e.target.value }
                          : item
                      )
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div className="w-20">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Cap
                </label>
                <input
                  type="number"
                  min={0}
                  required={shirtsEnabled}
                  placeholder="0"
                  value={s.stock_cap === 0 ? "" : s.stock_cap}
                  onChange={(e) =>
                    setShirtSizes((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              stock_cap:
                                e.target.value === ""
                                  ? 0
                                  : Math.max(0, Number(e.target.value) || 0)
                            }
                          : item
                      )
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setShirtSizes((prev) => prev.filter((_, i) => i !== idx))
                }
                aria-label="Remove shirt size"
                className="p-2 rounded-lg text-rose-700 hover:bg-rose-100 transition-colors duration-150"
              >
                <Trash2 className="w-4 h-4" />
              </button>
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
                    Short by {diff} {diff === 1 ? "unit" : "units"} (sizes may
                    sell out before slots)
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
        </>
        )}
      </div>

      {/* Shipping, Discounts & Bulk Promo */}
      <div className="pt-4 border-t border-paper-200 space-y-4">
        <div>
          <h4 className="font-display font-bold text-base text-slate-900">
            Shipping, Discounts &amp; Group Promos
          </h4>
          <p className="text-xs text-slate-500">
            Optional perks configured per event. Web admin fee per runner still
            applies to every registered runner (including free +1 slots).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Race-Kit Shipping */}
          <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-sm font-semibold text-slate-900">
                Race-Kit Shipping
              </span>
              <input
                type="checkbox"
                checked={shippingEnabled}
                onChange={(e) => setShippingEnabled(e.target.checked)}
                className="w-4 h-4 accent-volt-600"
              />
            </label>
            {eventType === "virtual" ? (
              <p className="text-xs text-slate-600">
                Uses your 5-region{" "}
                <strong className="text-slate-800">
                  Regional Shipping Rates (₱)
                </strong>{" "}
                configured above (NCR, Luzon, Visayas, Mindanao, Island).
              </p>
            ) : (
              <>
                <p className="text-xs text-slate-600">
                  Let runners choose Booth Pickup (₱0) or Delivery (+flat fee).
                </p>
                {shippingEnabled && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Flat Shipping Fee (₱)
                    </label>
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {/* Senior / PWD / Student Discount */}
          <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-sm font-semibold text-slate-900">
                Senior / PWD / Student
              </span>
              <input
                type="checkbox"
                checked={discountEnabled}
                onChange={(e) => setDiscountEnabled(e.target.checked)}
                className="w-4 h-4 accent-volt-600"
              />
            </label>
            <p className="text-xs text-slate-600">
              Applies to Race Fee only (requires ID # and ID photo upload).
            </p>
            {discountEnabled && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Discount (%)
                </label>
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
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>
            )}
          </div>

          {/* 10+1 Bulk Promo */}
          <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-sm font-semibold text-slate-900">
                Bulk Group Promo (10+1)
              </span>
              <input
                type="checkbox"
                checked={bulkPromoEnabled}
                onChange={(e) => setBulkPromoEnabled(e.target.checked)}
                className="w-4 h-4 accent-volt-600"
              />
            </label>
            <p className="text-xs text-slate-600">
              Lowest race fee(s) waived in group checkout; web admin fee still
              applies to all runners.
            </p>
            {bulkPromoEnabled && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Buy N Get 1 Free (N)
                </label>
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
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-paper-200 space-y-2">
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
              setWaiverText(buildDefaultWaiver(title, eventType));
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

      <div className="pt-4 border-t border-paper-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Event Photos (photographer links)
            </label>
            <p className="text-xs text-slate-500">
              Link your photographer&apos;s album or site (Google Drive, Facebook, etc.). Optional logo
              for credit. Shown on the race page only when a link is added.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setPhotoLinks((prev) => [...prev, { label: "", url: "", logo_url: "" }])
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Photo Link
          </button>
        </div>

        {photoLinks.map((item, idx) => (
          <div
            key={idx}
            className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-paper-200 bg-paper-50 p-3"
          >
            {item.logo_url ? (
              <img
                src={item.logo_url}
                alt="Photographer logo"
                className="w-12 h-12 rounded-full object-cover border border-paper-200 bg-white shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full border border-dashed border-slate-300 bg-white flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                Logo
              </div>
            )}
            <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={item.label}
                onChange={(e) =>
                  setPhotoLinks((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                  )
                }
                placeholder="e.g. Photos by Juan Dela Cruz"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              />
              <input
                type="url"
                value={item.url}
                onChange={(e) =>
                  setPhotoLinks((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, url: e.target.value } : row))
                  )
                }
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
            <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-paper-100 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              {uploadingLogoIdx === idx ? "..." : "Logo"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoLogoUpload(e, idx)}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setPhotoLinks((prev) => prev.filter((_, i) => i !== idx))}
              aria-label="Remove photo link"
              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors duration-150 shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="pt-4 border-t border-paper-200 space-y-4">
        {singletEnabled && finisherShirtEnabled && (
          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-paper-50 border border-paper-200 p-3.5">
              <input
                type="checkbox"
                checked={customFinisherStock}
                onChange={(e) => setCustomFinisherStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-track-700"
              />
              <span>
                <span className="block text-sm font-bold text-slate-900">
                  Use separate stock caps for Finisher Shirt
                </span>
                <span className="block text-xs text-slate-500">
                  Leave unchecked to keep Finisher Shirt stock synced with your
                  Singlet stock above.
                </span>
              </span>
            </label>

            {customFinisherStock && (
              <div className="rounded-xl bg-paper-50 border border-paper-200 p-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  Finisher Shirt Stock Caps (optional — blank / 0 = unlimited)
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
                          const val = Math.max(0, Number(e.target.value) || 0);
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

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900">
                Extra Apparel / Merch Items (Optional)
              </p>
              <p className="text-xs text-slate-500">
                Add items like Trucker Cap, Finisher Jacket, or Running Visor so
                runners select their option during registration.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "Trucker Cap", optionsText: "Free Size, Black, Navy" },
                { label: "Finisher Jacket", optionsText: "S, M, L, XL, 2XL" },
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
                      i === idx ? { ...row, optionsText: e.target.value } : row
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
                className="sm:col-span-1 p-2 rounded-lg text-rose-600 hover:bg-rose-50 justify-self-end"
                aria-label="Remove item"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-4 border-t border-paper-200 space-y-2">
        <label className="block text-sm font-medium text-slate-700">
          Refund &amp; Cancellation Policy
        </label>
        <textarea
          rows={3}
          value={refundPolicy}
          onChange={(e) => setRefundPolicy(e.target.value)}
          placeholder="e.g. Registration fees are non-refundable. If the event is cancelled, the organizer will refund via GCash within 14 days. Postponed events honor the same entry."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
        />
        <p className="text-xs text-slate-500">
          Shown to runners on the registration page. The organizer handles all refunds.
        </p>
      </div>

      {initialEvent?.id && (
        <div className="pt-4 border-t border-paper-200 space-y-2">
          <ResultsManager event={initialEvent} />
          <p className="text-xs text-slate-500">
            Results upload takes effect immediately and does not need the Save button below.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-sm font-semibold transition-colors duration-150"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || Boolean(uploadingAsset)}
          className="px-6 py-2.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-sm font-bold transition-colors duration-150 disabled:opacity-60"
        >
          {saving ? "Saving event..." : isEditing ? "Save event changes" : "Publish race page"}
        </button>
      </div>
    </form>
  );
}
