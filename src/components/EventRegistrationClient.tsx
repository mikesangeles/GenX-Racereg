"use client";

import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ImagePlus,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Upload,
  User,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { buildDefaultWaiver } from "@/lib/waiver";
import { VirtualFreeSignupCard } from "@/components/VirtualFreeSignupCard";
import { VirtualIntegrityRulesAccordion } from "@/components/VirtualIntegrityRulesAccordion";
import {
  SHIPPING_REGIONS,
  getShippingRateForRegion
} from "@/lib/virtual";
import {
  getEventAvailability,
  getExtraApparelAvailability,
  getEventBySlug,
  lookupRacePasses,
  submitGroupRegistration,
  uploadDiscountIdImage,
  uploadReceiptImage
} from "@/lib/data-service";
import {
  formatEventDate,
  formatEventDateRange,
  formatPhp,
  formatTimestamp,
  getActiveCategoryPrice,
  isEarlyBirdActive
} from "@/lib/format";
import { saveRacePass } from "@/lib/saved-passes";
import type {
  ClaimingMethod,
  DiscountType,
  EventAvailability,
  ExtraApparelAvailability,
  EventWithConfig,
  RacePassRecord,
  RunnerGender
} from "@/lib/types";
import { ClubLeaderboardCard } from "./ClubLeaderboardCard";
import { EventQrCard } from "./EventQrCard";
import { PaceCalculator } from "./PaceCalculator";
import { QrCodeCanvas } from "./QrCodeCanvas";
import { RacePassCard } from "./RacePassCard";

interface RunnerDraft {
  key: string;
  category_id: string;
  shirt_size_id: string;
  finisher_shirt_size: string;
  custom_item_selections: Record<string, string>;
  full_name: string;
  email: string;
  phone: string;
  gender: RunnerGender | "";
  birthdate: string;
  club_name: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  discount_type: DiscountType;
  discount_id_number: string;
  discount_id_url: string;
  discount_file_name: string;
  uploading_discount: boolean;
}

function createEmptyRunner(
  categoryId = "",
  shirtSizeId = ""
): RunnerDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category_id: categoryId,
    shirt_size_id: shirtSizeId,
    finisher_shirt_size: "",
    custom_item_selections: {},
    full_name: "",
    email: "",
    phone: "",
    gender: "",
    birthdate: "",
    club_name: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    discount_type: "none",
    discount_id_number: "",
    discount_id_url: "",
    discount_file_name: "",
    uploading_discount: false
  };
}

interface EventRegistrationClientProps {
  slug: string;
  initialEvent: EventWithConfig | null;
  initialAvailability: EventAvailability | null;
}

export function EventRegistrationClient({
  slug,
  initialEvent,
  initialAvailability
}: EventRegistrationClientProps) {
  const [event, setEvent] = useState<EventWithConfig | null>(initialEvent);
  const [availability, setAvailability] = useState<EventAvailability>(
    initialAvailability ?? { categories: [], shirt_sizes: [] }
  );
  const [loading, setLoading] = useState(!initialEvent);
  const [activeTab, setActiveTab] = useState<"register" | "lookup">("register");

  useEffect(() => {
    if (!event?.id) return;
    if (event.event_type === "virtual" && event.shipping_enabled) {
      setClaimingMethod("shipping");
    }
    let cancelled = false;
    getExtraApparelAvailability(event.id)
      .then((res) => {
        if (!cancelled) setExtraAvail(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [event?.id, event?.event_type, event?.shipping_enabled]);

  const [runners, setRunners] = useState<RunnerDraft[]>(() => [
    createEmptyRunner()
  ]);

  const [claimingMethod, setClaimingMethod] = useState<ClaimingMethod>(() =>
    initialEvent?.event_type === "virtual" && initialEvent.shipping_enabled
      ? "shipping"
      : "pickup"
  );
  const [extraAvail, setExtraAvail] = useState<ExtraApparelAvailability>({
    finisher_shirt: {},
    custom_items: {}
  });
  const [shippingAddress, setShippingAddress] = useState("");
  const [shippingRegion, setShippingRegion] = useState<string>("NCR");
  const [showShirtChart, setShowShirtChart] = useState(false);

  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [waiverTimestamp, setWaiverTimestamp] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [paymentConfirmedAt, setPaymentConfirmedAt] = useState("");

  const [gcashRefNo, setGcashRefNo] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptFileName, setReceiptFileName] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"" | "number" | "amount">("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdPasses, setCreatedPasses] = useState<RacePassRecord[] | null>(
    null
  );
  const [freeFormOpen, setFreeFormOpen] = useState(false);

  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState<RacePassRecord[] | null>(
    null
  );
  const [lookupError, setLookupError] = useState("");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => setShowStickyBar(window.scrollY > 480);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const clubParam = new URLSearchParams(window.location.search).get("club");
    if (!clubParam?.trim()) return;
    setRunners((prev) =>
      prev.length > 0 && !prev[0].club_name
        ? [{ ...prev[0], club_name: clubParam.trim() }, ...prev.slice(1)]
        : prev
    );
  }, []);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIndex(null);
        setLightboxZoomed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const freshEvent = await getEventBySlug(slug);
        if (!active) return;
        setEvent(freshEvent);
        if (freshEvent) {
          const avail = await getEventAvailability(freshEvent.id);
          if (!active) return;
          setAvailability(avail);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, [slug]);

  const catAvailMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of availability.categories) {
      map.set(item.id, item.remaining_slots);
    }
    return map;
  }, [availability.categories]);

  const shirtAvailMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of availability.shirt_sizes) {
      map.set(item.id, item.remaining_stock);
    }
    return map;
  }, [availability.shirt_sizes]);

  useEffect(() => {
    if (!event) return;
    const firstAvailableCat = event.categories.find(
      (c) => (catAvailMap.get(c.id) ?? c.slot_cap) > 0
    );
    const firstAvailableShirt = event.shirt_sizes.find(
      (s) => (shirtAvailMap.get(s.id) ?? s.stock_cap) > 0
    );
    setRunners((prev) =>
      prev.map((r) => ({
        ...r,
        category_id: r.category_id || firstAvailableCat?.id || "",
        shirt_size_id: r.shirt_size_id || firstAvailableShirt?.id || ""
      }))
    );
  }, [event, catAvailMap, shirtAvailMap]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto w-full px-4 py-16 text-center text-slate-600">
        Loading race registration details...
      </div>
    );
  }

  if (!event) {
    return (
      <div className="max-w-xl mx-auto w-full px-4 py-16 text-center space-y-4">
        <h1 className="font-display font-bold text-3xl text-slate-900">
          Race event not found
        </h1>
        <p className="text-base text-slate-600">
          Check the registration link shared by your organizer or browse open races on the home page.
        </p>
      </div>
    );
  }

  const earlyBirdActive = isEarlyBirdActive(event.early_bird_until);
  const isClosed = event.status !== "published";

  const buyCount = Math.max(1, event.bulk_promo_buy_count || 10);
  const freeSlotsCount = event.bulk_promo_enabled
    ? Math.floor(runners.length / (buyCount + 1))
    : 0;

  const perRunnerBase = runners.map((r, idx) => {
    const cat = event.categories.find((c) => c.id === r.category_id);
    const shirt = event.shirt_sizes.find((s) => s.id === r.shirt_size_id);
    const priceInfo = cat
      ? getActiveCategoryPrice(cat, event.early_bird_until)
      : { feePhp: 0, tier: "regular" as const };
    const discountPct =
      event.discount_enabled && r.discount_type !== "none"
        ? Math.min(100, Math.max(0, event.discount_percent || 20))
        : 0;
    const discountAmt = Math.round((priceInfo.feePhp * discountPct) / 100);
    const netAfterDiscount = Math.max(0, priceInfo.feePhp - discountAmt);
    return {
      idx,
      cat,
      shirt,
      baseFeePhp: priceInfo.feePhp,
      tier: priceInfo.tier,
      discountAmt,
      netAfterDiscount
    };
  });

  const promoFreeIndices = new Set<number>();
  if (freeSlotsCount > 0) {
    const sorted = [...perRunnerBase].sort(
      (a, b) => a.netAfterDiscount - b.netAfterDiscount
    );
    for (let i = 0; i < freeSlotsCount && i < sorted.length; i++) {
      promoFreeIndices.add(sorted[i].idx);
    }
  }

  let totalRaceFeesPhp = 0;
  let totalDiscountSavingsPhp = 0;
  let totalPromoSavingsPhp = 0;

  const runnerPricing = perRunnerBase.map((item) => {
    const isPromoFree = promoFreeIndices.has(item.idx);
    const finalRaceFee = isPromoFree ? 0 : item.netAfterDiscount;
    totalRaceFeesPhp += finalRaceFee;
    totalDiscountSavingsPhp += item.discountAmt;
    if (isPromoFree) {
      totalPromoSavingsPhp += item.netAfterDiscount;
    }
    return {
      ...item,
      isPromoFree,
      finalRaceFee
    };
  });

  const isAllFreeVirtual =
    event.event_type === "virtual" &&
    event.allow_free_digital_tier !== false &&
    event.categories.length > 0 &&
    event.categories.every(
      (c) => getActiveCategoryPrice(c, event.early_bird_until).feePhp === 0
    );
  const isHybridVirtual = event.event_type === "virtual" && !isAllFreeVirtual;
  const paidVirtualRunnersCount = runnerPricing.filter(
    (rp) => rp.finalRaceFee > 0
  ).length;
  const isSelectedVirtualFree =
    isHybridVirtual && paidVirtualRunnersCount === 0;

  const organizerAbsorbsFee = Boolean(event.organizer_absorbs_admin_fee);
  const totalAdminFeePhp = organizerAbsorbsFee
    ? 0
    : event.event_type === "virtual"
    ? event.admin_fee_php * paidVirtualRunnersCount
    : event.admin_fee_php * runners.length;
  const shippingFeePhp = isHybridVirtual
    ? isSelectedVirtualFree
      ? 0
      : getShippingRateForRegion(event.shipping_rates_json, shippingRegion)
    : event.shipping_enabled && claimingMethod === "shipping"
    ? (event.shipping_fee_php ?? 0)
    : 0;
  const totalFeePhp = totalRaceFeesPhp + totalAdminFeePhp + shippingFeePhp;
  const isFreeVirtualTotal =
    event.event_type === "virtual" && totalFeePhp === 0;
  const hasApparel =
    event.singlet_enabled !== false || event.finisher_shirt_enabled !== false;
  const waiverStepNum =
    event.shipping_enabled && !isSelectedVirtualFree ? 3 : 2;
  const paymentStepNum = waiverStepNum + 1;
  const anyUploadingDiscount = runners.some((r) => r.uploading_discount);

  const runnersNeededForNextFree = event.bulk_promo_enabled
    ? buyCount + 1 - (runners.length % (buyCount + 1))
    : 0;

  const updateRunner = (idx: number, patch: Partial<RunnerDraft>) => {
    setRunners((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, ...patch } : r))
    );
  };

  const addRunner = () => {
    const firstAvailableCat = event.categories.find(
      (c) => (catAvailMap.get(c.id) ?? c.slot_cap) > 0
    );
    const firstAvailableShirt = event.shirt_sizes.find(
      (s) => (shirtAvailMap.get(s.id) ?? s.stock_cap) > 0
    );
    const first = runners[0];
    setRunners((prev) => [
      ...prev,
      {
        ...createEmptyRunner(
          first?.category_id || firstAvailableCat?.id || "",
          first?.shirt_size_id || firstAvailableShirt?.id || ""
        ),
        club_name: first?.club_name || "",
        emergency_contact_name: first?.emergency_contact_name || "",
        emergency_contact_phone: first?.emergency_contact_phone || ""
      }
    ]);
  };

  const removeRunner = (idx: number) => {
    if (runners.length <= 1) return;
    setRunners((prev) => prev.filter((_, i) => i !== idx));
  };

  const copyValue = async (text: string, key: "number" | "amount") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const handleWaiverChange = (checked: boolean) => {
    setWaiverAccepted(checked);
    setWaiverTimestamp(checked ? new Date().toISOString() : "");
  };

  const handleReceiptSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError("");
    setUploadingReceipt(true);
    try {
      const uploadedUrl = await uploadReceiptImage(file, event.slug);
      setReceiptUrl(uploadedUrl);
      setReceiptFileName(file.name);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Could not process receipt image."
      );
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleDiscountIdSelect = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError("");
    updateRunner(idx, { uploading_discount: true });
    try {
      const uploadedUrl = await uploadDiscountIdImage(file, event.slug);
      updateRunner(idx, {
        discount_id_url: uploadedUrl,
        discount_file_name: file.name,
        uploading_discount: false
      });
    } catch (err) {
      updateRunner(idx, { uploading_discount: false });
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Could not process discount ID image."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");

    if (isClosed) {
      setSubmitError("Registration for this race is currently closed.");
      return;
    }

    const catRequested = new Map<string, number>();
    const shirtRequested = new Map<string, number>();

    for (let i = 0; i < runners.length; i++) {
      const r = runners[i];
      const label = runners.length > 1 ? `Runner #${i + 1}: ` : "";
      if (!r.category_id) {
        setSubmitError(`${label}Please choose an available race category.`);
        return;
      }
      if (hasApparel && !r.shirt_size_id) {
        setSubmitError(`${label}Please select an available singlet size.`);
        return;
      }
      catRequested.set(
        r.category_id,
        (catRequested.get(r.category_id) ?? 0) + 1
      );
      if (hasApparel && r.shirt_size_id) {
        shirtRequested.set(
          r.shirt_size_id,
          (shirtRequested.get(r.shirt_size_id) ?? 0) + 1
        );
      }

      if (event.discount_enabled && r.discount_type !== "none") {
        if (!r.discount_id_number.trim()) {
          setSubmitError(
            `${label}Please enter the Senior/PWD/Student ID number.`
          );
          return;
        }
        if (!r.discount_id_url) {
          setSubmitError(
            `${label}Please upload a photo of the Senior/PWD/Student ID.`
          );
          return;
        }
      }
    }

    for (const [catId, count] of catRequested.entries()) {
      const cat = event.categories.find((c) => c.id === catId);
      const rem = catAvailMap.get(catId) ?? cat?.slot_cap ?? 0;
      if (count > rem) {
        setSubmitError(
          `Not enough slots remaining for ${cat?.name || "category"} (${rem} left).`
        );
        return;
      }
    }

    if (hasApparel) {
      for (const [shirtId, count] of shirtRequested.entries()) {
        const shirt = event.shirt_sizes.find((s) => s.id === shirtId);
        const rem = shirtAvailMap.get(shirtId) ?? shirt?.stock_cap ?? 0;
        if (count > rem) {
          setSubmitError(
            `Not enough stock remaining for singlet ${shirt?.size_code || "size"} (${rem} left).`
          );
          return;
        }
      }
    }

    if (
      event.shipping_enabled &&
      claimingMethod === "shipping" &&
      shippingAddress.trim().length < 8
    ) {
      setSubmitError(
        "Please enter your complete delivery address for race-kit shipping."
      );
      return;
    }

    const missingGenderIdx = runners.findIndex((r) => !r.gender);
    if (missingGenderIdx !== -1) {
      setSubmitError(
        `Please select a gender for Runner #${missingGenderIdx + 1}.`
      );
      return;
    }

    if (!waiverAccepted || !waiverTimestamp) {
      setSubmitError("You must accept the Digital Waiver before submitting.");
      return;
    }
    if (!privacyAccepted) {
      setSubmitError(
        "Please accept the RA 10173 Data Privacy notice before submitting."
      );
      return;
    }
    if (isFreeVirtualTotal) {
      setSubmitError(
        "This entry is FREE (₱0) — no GCash upload is needed. Use the green 'Register Free (₱0)' card at the top to complete your instant auto-approved registration."
      );
      return;
    }
    if (!paymentConfirmed || !paymentConfirmedAt) {
      setSubmitError(
        "Please tick the payment confirmation: verify your details and the GCash account name and number.",
      );
      return;
    }
    if (gcashRefNo.trim().length < 4) {
      setSubmitError("Please enter your GCash reference number.");
      return;
    }
    if (!receiptUrl) {
      setSubmitError(
        "Please upload your GCash payment receipt screenshot."
      );
      return;
    }

    setSubmitting(true);
    try {
      const passes = await submitGroupRegistration({
        event_id: event.id,
        gcash_ref_no: gcashRefNo.trim(),
        receipt_url: receiptUrl,
        waiver_accepted: true,
        waiver_accepted_at: waiverTimestamp,
        payment_confirmed_at: paymentConfirmedAt,
        claiming_method: event.shipping_enabled ? claimingMethod : "pickup",
        shipping_address:
          event.shipping_enabled && claimingMethod === "shipping"
            ? isHybridVirtual && shippingRegion
              ? `[Region: ${shippingRegion}] ${shippingAddress.trim()}`
              : shippingAddress.trim()
            : "",
        runners: runners.map((r) => {
          const selectedCat = event.categories.find((c) => c.id === r.category_id);
          const includesFinisherShirt = Boolean(
            selectedCat && /finisher\s*shirt|f-?shirt/i.test(selectedCat.inclusions || "")
          );
          return {
            category_id: r.category_id,
            shirt_size_id: r.shirt_size_id,
            finisher_shirt_size:
              event.finisher_shirt_enabled !== false &&
              (event.singlet_enabled === false || includesFinisherShirt)
                ? (event.singlet_enabled === false
                    ? ""
                    : r.finisher_shirt_size) ||
                  event.shirt_sizes.find((s) => s.id === r.shirt_size_id)
                    ?.size_code ||
                  ""
                : "",
            custom_item_selections: r.custom_item_selections ?? {},
            full_name: r.full_name.trim(),
            email: r.email.trim(),
            phone: r.phone.trim(),
            gender: (r.gender || "Prefer not to say") as RunnerGender,
          birthdate: r.birthdate,
          club_name: r.club_name.trim(),
          emergency_contact_name: r.emergency_contact_name.trim(),
          emergency_contact_phone: r.emergency_contact_phone.trim(),
          discount_type: event.discount_enabled ? r.discount_type : "none",
          discount_id_number:
            event.discount_enabled && r.discount_type !== "none"
              ? r.discount_id_number.trim()
              : "",
          discount_id_url:
            event.discount_enabled && r.discount_type !== "none"
              ? r.discount_id_url
              : ""
          };
        })
      });
      setCreatedPasses(passes);
      if (typeof window !== "undefined" && passes.length === 1) {
        window.history.replaceState(
          null,
          "",
          `/r/${event.slug}/pass/${passes[0].registration_code}`
        );
      }
      for (const pass of passes) {
        fetch("/api/email", {
          method: "POST",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "submitted",
            registrationCode: pass.registration_code,
            eventSlug: event.slug
          })
        }).catch(() => {
          // Non-blocking email notification
        });
      }
      const refreshedAvail = await getEventAvailability(event.id);
      setAvailability(refreshedAvail);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Could not complete registration. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError("");
    if (!lookupQuery.trim()) return;
    setLookupLoading(true);
    try {
      const hits = await lookupRacePasses(lookupQuery.trim(), event.slug);
      setLookupResults(hits);
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : "Lookup failed. Please try again."
      );
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="flex flex-col pb-28 sm:pb-24">
      <section className="bg-abyss text-white">
        <div className="max-w-4xl mx-auto w-full bg-abyss sm:pt-4 sm:px-6">
          <div className="overflow-hidden sm:rounded-2xl bg-abyss sm:border sm:border-petroleum-800/80">
            <img
              src={event.poster_url || "/images/event-tagaytay-sunrise.jpg"}
              alt={event.title}
              className="w-full h-auto block"
            />
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-3 pb-4 sm:pt-5 sm:pb-6">
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl lg:text-5xl tracking-tight text-white leading-tight">
            {event.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-track-300 shrink-0" />
              {formatEventDateRange(event)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-track-300 shrink-0" />
              {event.venue}, {event.city}
            </span>
          </div>
        </div>

        <div className="bg-petroleum-900 border-t border-petroleum-800">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5 text-sm">
              <p className="text-slate-200">
                {event.organizer_name &&
                event.organizer_name.trim().toLowerCase() !==
                  event.title.trim().toLowerCase() ? (
                  <>
                    Organized by{" "}
                    <span className="font-semibold text-white">
                      {event.organizer_name}
                    </span>
                    {event.organizer_contact ? ` · ${event.organizer_contact}` : ""}
                  </>
                ) : (
                  event.organizer_contact || (
                    <>
                      Hosted on{" "}
                      <span className="font-semibold text-white">
                        GenX-Racereg
                      </span>
                    </>
                  )
                )}
              </p>
              {event.gun_start_note && (
                <p className="text-xs text-track-300">{event.gun_start_note}</p>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Event view"
              className="inline-flex p-1 rounded-xl bg-abyss border border-petroleum-700 self-start sm:self-auto shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "register"}
                onClick={() => setActiveTab("register")}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
                  activeTab === "register"
                    ? "bg-track-400 text-abyss"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Register
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "lookup"}
                onClick={() => setActiveTab("lookup")}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
                  activeTab === "lookup"
                    ? "bg-track-400 text-abyss"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                My Race Pass
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 pt-8">
        {activeTab === "lookup" ? (
          <div className="space-y-6">
            <div className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  Find Your QR Race Pass
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  No runner account needed. Enter your GENX code, email, mobile number, or GCash reference number.
                </p>
              </div>
              <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    placeholder="e.g. GENX-7K4M2P or email or 0917..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="px-5 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-semibold transition-colors duration-150 disabled:opacity-60"
                >
                  {lookupLoading ? "Searching..." : "Check Status"}
                </button>
              </form>
              {lookupError && (
                <p className="text-sm text-rose-700">{lookupError}</p>
              )}
            </div>

            {lookupResults && lookupResults.length === 0 && (
              <div className="rounded-2xl bg-white border border-paper-200 p-6 text-center text-sm text-slate-600">
                No matching registration found for this event. Double-check your code, email, or GCash reference number.
              </div>
            )}

            {lookupResults &&
              lookupResults.map((pass) => (
                <RacePassCard
                  key={pass.id}
                  pass={pass}
                  showEventLink={false}
                />
              ))}
          </div>
        ) : createdPasses && createdPasses.length > 0 ? (
          <div className="space-y-6">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-emerald-950">
                  {createdPasses.length > 1
                    ? `Group registration received! ${createdPasses.length} QR Race Passes are ready.`
                    : "Registration received! Your QR Race Pass is ready."}
                </h2>
                <p className="text-sm text-emerald-900">
                  Bookmark or save each QR Race Pass below. The organizer will verify your GCash Ref # ({createdPasses[0].gcash_ref_no}) and assign official bib numbers.
                </p>
              </div>
            </div>

            <div className="space-y-5">
              {createdPasses.map((pass) => (
                <RacePassCard
                  key={pass.id}
                  pass={pass}
                  showEventLink={false}
                />
              ))}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setCreatedPasses(null);
                  setRunners([createEmptyRunner()]);
                  setClaimingMethod("pickup");
                  setShippingAddress("");
                  setGcashRefNo("");
                  setReceiptUrl("");
                  setReceiptFileName("");
                  setWaiverAccepted(false);
                  setWaiverTimestamp("");
                  setPaymentConfirmed(false);
                  setPaymentConfirmedAt("");
                  if (typeof window !== "undefined") {
                    window.history.replaceState(null, "", `/r/${event.slug}`);
                  }
                }}
                className="text-sm font-semibold text-track-700 hover:text-abyss transition-colors duration-150"
              >
                Register another runner or group
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {event.description && (
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            )}

            {event.entitlement_images && event.entitlement_images.length > 0 && (
              <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-xl text-slate-900">
                    Race Entitlements &amp; Designs
                  </h2>
                  <span className="text-xs text-slate-500">
                    Tap any image to view &amp; zoom
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {event.entitlement_images.map((item, idx) => (
                    <button
                      key={`${item.label}-${idx}`}
                      type="button"
                      onClick={() => {
                        setLightboxIndex(idx);
                        setLightboxZoomed(false);
                      }}
                      className="group text-left rounded-xl border border-paper-200 bg-paper-50 overflow-hidden hover:border-track-400 transition-colors duration-150"
                    >
                      <div className="relative aspect-square w-full bg-white overflow-hidden">
                        <img
                          src={item.image_url}
                          alt={item.label || "Race entitlement"}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        <span className="absolute right-2 bottom-2 w-7 h-7 rounded-lg bg-abyss/80 text-white flex items-center justify-center">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <p className="px-2.5 py-2 text-xs font-semibold text-slate-800 truncate">
                        {item.label || "Race Entitlement"}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {event.has_results && (
              <a
                href={`/r/${event.slug}/results`}
                className="block rounded-2xl bg-abyss text-white p-4 text-sm font-semibold hover:bg-petroleum-900 transition-colors duration-150"
              >
                Race results are out! Tap to see your time and download your finisher card
              </a>
            )}

            {event.photo_links && event.photo_links.length > 0 && (
              <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-3">
                <h2 className="font-display font-bold text-xl text-slate-900">Event Photos</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {event.photo_links.map((item, idx) => (
                    <a
                      key={`${item.url}-${idx}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="flex items-center gap-3 rounded-xl border border-paper-200 bg-paper-50 p-3 hover:border-track-400 transition-colors duration-150"
                    >
                      {item.logo_url ? (
                        <img
                          src={item.logo_url}
                          alt={item.label || "Photographer"}
                          className="w-11 h-11 rounded-full object-cover border border-paper-200 bg-white shrink-0"
                        />
                      ) : (
                        <span className="w-11 h-11 rounded-full bg-track-400/20 text-track-700 flex items-center justify-center text-lg shrink-0">
                          📷
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 truncate">
                          {item.label || "View event photos"}
                        </span>
                        <span className="block text-xs text-slate-500">Open photo album</span>
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PaceCalculator />
              <ClubLeaderboardCard eventSlug={event.slug} />
            </div>

            <EventQrCard
              slug={event.slug}
              title={event.title}
              eventDate={event.event_date}
              city={event.city}
              organizerName={event.organizer_name}
              audience="runner"
            />

            {event.event_type === "virtual" && (
              <VirtualFreeSignupCard
                event={event}
                defaultOpen={isAllFreeVirtual && event.status === "published"}
                hidePaidFormNote={isAllFreeVirtual || freeFormOpen}
                onOpenChange={setFreeFormOpen}
                onRegistered={(pass) => {
                  saveRacePass(pass);
                  setCreatedPasses([pass]);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}

            {event.status === "draft" ? (
              <div className="rounded-2xl bg-sky-50 border border-sky-300 p-4 text-sm text-sky-950 flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-sky-600 shrink-0" />
                <span>
                  <strong>DRAFT PREVIEW MODE:</strong> This unpublished page is only visible to you and GEN-X RUNNING. Review all prices, categories, singlet sizes, and GCash details, then approve or request changes in <strong>/admin</strong>.
                </span>
              </div>
            ) : isClosed ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-950 flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                Registration for this race is closed. Use the My Race Pass tab to check existing entries.
              </div>
            ) : null}

            {!(isAllFreeVirtual || freeFormOpen) && (
            <form onSubmit={handleSubmit} className="space-y-6">
            {event.bulk_promo_enabled && (
              <div className="rounded-2xl bg-track-300/20 border border-track-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-track-700 shrink-0" />
                  <div className="text-sm text-slate-900">
                    <span className="font-bold">
                      Buy {buyCount} Get 1 Free Group Promo:
                    </span>{" "}
                    {freeSlotsCount > 0 ? (
                      <span className="font-semibold text-emerald-800">
                        {freeSlotsCount} free race slot
                        {freeSlotsCount > 1 ? "s" : ""} unlocked (-
                        {formatPhp(totalPromoSavingsPhp)} race fee)! Web admin
                        fee still applies to all runners.
                      </span>
                    ) : (
                      <span>
                        Add {runnersNeededForNextFree} more runner
                        {runnersNeededForNextFree > 1 ? "s" : ""} to get the
                        lowest race fee FREE.
                      </span>
                    )}
                  </div>
                </div>
                {earlyBirdActive && event.early_bird_until && (
                  <span className="text-xs font-semibold text-track-700 shrink-0">
                    Early bird until {formatEventDate(event.early_bird_until)}
                  </span>
                )}
              </div>
            )}

            <div className="space-y-6">
              {runners.map((r, idx) => {
                const pricing = runnerPricing[idx];
                const runnerLabel =
                  runners.length > 1 ? `Runner #${idx + 1}` : "Runner";

                return (
                  <div
                    key={r.key}
                    className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-200 pb-3">
                      <div className="flex items-center gap-2.5">
                        <User className="w-5 h-5 text-track-700" />
                        <h2 className="font-display font-bold text-2xl text-slate-900">
                          {runners.length > 1
                            ? `1.${idx + 1} ${runnerLabel}`
                            : hasApparel
                              ? event.event_type === "virtual"
                                ? "1. Distance, Finisher Shirt & Runner Details"
                                : "1. Distance, Singlet & Runner Details"
                              : "1. Distance & Runner Details"}
                        </h2>
                        {pricing.isPromoFree && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold">
                            <Sparkles className="w-3 h-3" />
                            10+1 FREE RACE FEE
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        {!event.bulk_promo_enabled &&
                          idx === 0 &&
                          earlyBirdActive &&
                          event.early_bird_until && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-track-700">
                              <Sparkles className="w-3.5 h-3.5" />
                              Early bird until{" "}
                              {formatEventDate(event.early_bird_until)}
                            </span>
                          )}
                        {runners.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRunner(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors duration-150"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Category */}
                    <div
                      className={
                        event.categories.length === 3
                          ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3"
                          : "grid grid-cols-1 sm:grid-cols-2 gap-3"
                      }
                    >
                      {event.categories.map((cat) => {
                        const remaining =
                          catAvailMap.get(cat.id) ?? cat.slot_cap;
                        const soldOut = remaining <= 0;
                        const selected = r.category_id === cat.id && !soldOut;
                        const activePrice = getActiveCategoryPrice(
                          cat,
                          event.early_bird_until
                        );

                        return (
                          <label
                            key={cat.id}
                            className={`relative rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors duration-150 ${
                              soldOut
                                ? "bg-paper-100 border-paper-200 opacity-60 cursor-not-allowed"
                                : selected
                                ? "bg-track-300/15 border-track-600 ring-1 ring-track-600 cursor-pointer"
                                : "bg-white border-paper-200 hover:border-slate-300 cursor-pointer"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`category_${r.key}`}
                              value={cat.id}
                              disabled={soldOut}
                              checked={selected}
                              onChange={() =>
                                updateRunner(idx, { category_id: cat.id })
                              }
                              className="sr-only"
                            />
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-base font-bold text-slate-900">
                                  {cat.name}
                                </p>
                                <p className="text-xs text-slate-600 mt-0.5">
                                  {event.event_type === "virtual" &&
                                  event.singlet_enabled !== true
                                    ? (cat.inclusions || "")
                                        .split(",")
                                        .map((item) => item.trim())
                                        .filter(
                                          (item) =>
                                            item &&
                                            !/^(event\s+)?singlet$/i.test(item)
                                        )
                                        .join(", ")
                                    : cat.inclusions}
                                </p>
                              </div>
                              <div className="text-right shrink-0 tabular-nums">
                                <p
                                  className={`text-lg font-extrabold ${
                                    activePrice.feePhp === 0
                                      ? "text-emerald-700"
                                      : "text-slate-900"
                                  }`}
                                >
                                  {activePrice.feePhp === 0
                                    ? "FREE (₱0)"
                                    : formatPhp(activePrice.feePhp)}
                                </p>
                                {activePrice.tier === "early_bird" &&
                                  cat.regular_fee_php >
                                    cat.early_bird_fee_php && (
                                    <p className="text-xs text-slate-400 line-through">
                                      {formatPhp(cat.regular_fee_php)}
                                    </p>
                                  )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-xs tabular-nums">
                              <span
                                className={
                                  soldOut
                                    ? "font-bold text-rose-700"
                                    : remaining <= 10
                                    ? "font-semibold text-amber-700"
                                    : "text-slate-600"
                                }
                              >
                                {soldOut
                                  ? "Sold out"
                                  : `${remaining} of ${cat.slot_cap} slots left`}
                              </span>
                              <span className="font-semibold text-slate-500">
                                {cat.distance_label}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    {/* Primary Shirt Size (Singlet, or Finisher Shirt when Singlet is toggled off) */}
                    {(() => {
                      const selectedCat = event.categories.find(
                        (c) => c.id === r.category_id
                      );
                      const apparelEnabled =
                        event.singlet_enabled !== false ||
                        event.finisher_shirt_enabled !== false;
                      const catIncludesShirt =
                        event.event_type !== "virtual" ||
                        Boolean(
                          selectedCat &&
                            (/shirt|singlet/i.test(selectedCat.inclusions || "") ||
                              /shirt/i.test(selectedCat.name || ""))
                        );
                      if (!apparelEnabled || !catIncludesShirt) return null;
                      return (
                    <div className="pt-1 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {event.singlet_enabled === false &&
                          event.finisher_shirt_enabled !== false
                            ? "Finisher Shirt Size"
                            : "Event Singlet Size"}
                        </p>
                        <div className="flex items-center gap-3">
                          {event.event_type === "virtual" && (
                            <button
                              type="button"
                              onClick={() => setShowShirtChart((v) => !v)}
                              className="text-xs font-bold text-indigo-700 hover:text-indigo-900 underline underline-offset-2"
                            >
                              {showShirtChart
                                ? "Hide Size Chart"
                                : "Standard PH Size Chart (in)"}
                            </button>
                          )}
                          <p className="text-xs text-slate-500">
                            Live inventory per size
                          </p>
                        </div>
                      </div>

                      {event.event_type === "virtual" && showShirtChart && (
                        <div className="rounded-xl bg-paper-50 border border-paper-200 p-3 text-xs space-y-2 overflow-x-auto">
                          <p className="font-bold text-slate-800">
                            Standard PH Unisex Dri-Fit Size Chart (inches)
                          </p>
                          <table className="w-full text-left tabular-nums">
                            <thead className="text-slate-500 border-b border-paper-200">
                              <tr>
                                <th className="py-1 pr-3 font-semibold">Size</th>
                                <th className="py-1 px-2 font-semibold">XS</th>
                                <th className="py-1 px-2 font-semibold">S</th>
                                <th className="py-1 px-2 font-semibold">M</th>
                                <th className="py-1 px-2 font-semibold">L</th>
                                <th className="py-1 px-2 font-semibold">XL</th>
                                <th className="py-1 pl-2 font-semibold">2XL</th>
                              </tr>
                            </thead>
                            <tbody className="text-slate-700 divide-y divide-paper-200">
                              <tr>
                                <td className="py-1 pr-3 font-semibold">Chest</td>
                                <td className="py-1 px-2">18&quot;</td>
                                <td className="py-1 px-2">19&quot;</td>
                                <td className="py-1 px-2">20&quot;</td>
                                <td className="py-1 px-2">21&quot;</td>
                                <td className="py-1 px-2">22&quot;</td>
                                <td className="py-1 pl-2">23&quot;</td>
                              </tr>
                              <tr>
                                <td className="py-1 pr-3 font-semibold">Length</td>
                                <td className="py-1 px-2">25&quot;</td>
                                <td className="py-1 px-2">26&quot;</td>
                                <td className="py-1 px-2">27&quot;</td>
                                <td className="py-1 px-2">28&quot;</td>
                                <td className="py-1 px-2">29&quot;</td>
                                <td className="py-1 pl-2">30&quot;</td>
                              </tr>
                            </tbody>
                          </table>
                          <p className="text-[11px] text-slate-500">
                            Standard Asian/PH flat-lay reference (±0.5&quot; tolerance).
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                        {event.shirt_sizes.map((shirt) => {
                          const remaining =
                            shirtAvailMap.get(shirt.id) ?? shirt.stock_cap;
                          const soldOut = remaining <= 0;
                          const selected =
                            r.shirt_size_id === shirt.id && !soldOut;

                          return (
                            <label
                              key={shirt.id}
                              title={shirt.size_label}
                              className={`rounded-xl border px-3 py-2.5 text-center transition-colors duration-150 ${
                                soldOut
                                  ? "bg-paper-100 border-paper-200 opacity-55 cursor-not-allowed"
                                  : selected
                                  ? "bg-abyss text-white border-abyss cursor-pointer"
                                  : "bg-white border-paper-200 text-slate-900 hover:border-slate-400 cursor-pointer"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`shirt_size_${r.key}`}
                                value={shirt.id}
                                disabled={soldOut}
                                checked={selected}
                                onChange={() =>
                                  updateRunner(idx, { shirt_size_id: shirt.id })
                                }
                                className="sr-only"
                              />
                              <span className="block font-display font-bold text-xl leading-none">
                                {shirt.size_code}
                              </span>
                              <span
                                className={`block text-xs mt-1 tabular-nums ${
                                  soldOut
                                    ? "font-bold text-rose-600"
                                    : selected
                                    ? "text-track-300"
                                    : "text-slate-500"
                                }`}
                              >
                                {soldOut ? "Sold out" : `${remaining} left`}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                      );
                    })()}

                    {/* Finisher Shirt Size (Default ON when both enabled & category includes it) & Custom Apparel Items */}
                    {(() => {
                      const selectedCat = event.categories.find(
                        (c) => c.id === r.category_id
                      );
                      const showFinisherShirt =
                        event.singlet_enabled !== false &&
                        event.finisher_shirt_enabled !== false &&
                        Boolean(
                          selectedCat &&
                            /finisher\s*shirt|f-?shirt/i.test(
                              selectedCat.inclusions || ""
                            )
                        );
                      const hasCustomApparel =
                        (event.custom_apparel_items?.length ?? 0) > 0;
                      if (!showFinisherShirt && !hasCustomApparel) return null;
                      return (
                      <div className="pt-2 border-t border-paper-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {showFinisherShirt && (
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                              Finisher Shirt Size
                            </label>
                            <select
                              value={
                                r.finisher_shirt_size ||
                                event.shirt_sizes.find(
                                  (s) => s.id === r.shirt_size_id
                                )?.size_code ||
                                ""
                              }
                              onChange={(e) =>
                                updateRunner(idx, {
                                  finisher_shirt_size: e.target.value
                                })
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                            >
                              {event.shirt_sizes.map((s) => {
                                const explicitCap =
                                  event.finisher_shirt_stock?.[s.size_code] ?? 0;
                                const cap =
                                  explicitCap > 0 ? explicitCap : s.stock_cap;
                                const used =
                                  extraAvail.finisher_shirt?.[s.size_code] ?? 0;
                                const remaining = cap > 0 ? Math.max(0, cap - used) : null;
                                const soldOut = remaining !== null && remaining <= 0;
                                return (
                                  <option
                                    key={s.id}
                                    value={s.size_code}
                                    disabled={soldOut}
                                  >
                                    {s.size_code}
                                    {s.size_label ? ` — ${s.size_label}` : ""}
                                    {remaining !== null
                                      ? soldOut
                                        ? " (Sold out)"
                                        : ` (${remaining} left)`
                                      : ""}
                                  </option>
                                );
                              })}
                            </select>
                            <p className="text-xs text-slate-500 mt-1">
                              Defaults to your singlet size; change if you want
                              a different fit.
                            </p>
                          </div>
                        )}

                        {(event.custom_apparel_items ?? []).map((item) => (
                          <div key={item.id}>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                              {item.label}
                            </label>
                            <select
                              value={
                                r.custom_item_selections?.[item.label] ??
                                item.options[0] ??
                                ""
                              }
                              onChange={(e) =>
                                updateRunner(idx, {
                                  custom_item_selections: {
                                    ...(r.custom_item_selections ?? {}),
                                    [item.label]: e.target.value
                                  }
                                })
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                            >
                              {item.options.map((opt) => {
                                const cap = item.stock_caps?.[opt] ?? 0;
                                const used =
                                  extraAvail.custom_items?.[item.label]?.[opt] ?? 0;
                                const remaining = cap > 0 ? Math.max(0, cap - used) : null;
                                const soldOut = remaining !== null && remaining <= 0;
                                return (
                                  <option
                                    key={opt}
                                    value={opt}
                                    disabled={soldOut}
                                  >
                                    {opt}
                                    {remaining !== null
                                      ? soldOut
                                        ? " (Sold out)"
                                        : ` (${remaining} left)`
                                      : ""}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        ))}
                      </div>
                      );
                    })()}

                    {/* Runner Personal Fields */}
                    <div className="pt-2 border-t border-paper-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Full Name (for Bib &amp; Race Pass) *
                        </label>
                        <input
                          type="text"
                          required
                          value={r.full_name}
                          onChange={(e) =>
                            updateRunner(idx, { full_name: e.target.value })
                          }
                          placeholder="Juan Dela Cruz"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          value={r.email}
                          onChange={(e) =>
                            updateRunner(idx, { email: e.target.value })
                          }
                          placeholder="runner@email.com"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Mobile Number (GCash / SMS) *
                        </label>
                        <input
                          type="tel"
                          required
                          value={r.phone}
                          onChange={(e) =>
                            updateRunner(idx, { phone: e.target.value })
                          }
                          placeholder="0917 000 0000"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Gender *
                        </label>
                        <select
                          required
                          value={r.gender}
                          onChange={(e) =>
                            updateRunner(idx, {
                              gender: e.target.value as RunnerGender
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-track-600"
                        >
                          <option value="" disabled>
                            Select gender
                          </option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Prefer not to say">
                            Prefer not to say
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Birthdate *
                        </label>
                        <input
                          type="date"
                          required
                          value={r.birthdate}
                          onChange={(e) =>
                            updateRunner(idx, { birthdate: e.target.value })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Running Club / Team (optional)
                        </label>
                        <input
                          type="text"
                          value={r.club_name}
                          onChange={(e) =>
                            updateRunner(idx, { club_name: e.target.value })
                          }
                          placeholder="e.g. GEN-X RUNNING, Cavite Road Runners"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Emergency Contact Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={r.emergency_contact_name}
                          onChange={(e) =>
                            updateRunner(idx, {
                              emergency_contact_name: e.target.value
                            })
                          }
                          placeholder="Contact person"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Emergency Contact Phone *
                        </label>
                        <input
                          type="tel"
                          required
                          value={r.emergency_contact_phone}
                          onChange={(e) =>
                            updateRunner(idx, {
                              emergency_contact_phone: e.target.value
                            })
                          }
                          placeholder="0918 000 0000"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                        />
                      </div>
                    </div>

                    {/* Optional Senior / PWD / Student Discount */}
                    {event.discount_enabled && (
                      <div className="pt-3 border-t border-paper-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                            <Tag className="w-4 h-4 text-track-700" />
                            Senior / PWD / Student Discount (
                            {event.discount_percent}% off race fee)
                          </label>
                          {pricing.discountAmt > 0 && (
                            <span className="text-xs font-bold text-emerald-700 tabular-nums">
                              -{formatPhp(pricing.discountAmt)} applied
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(
                            [
                              { val: "none", label: "Regular (No ID)" },
                              { val: "senior", label: "Senior Citizen" },
                              { val: "pwd", label: "PWD" },
                              { val: "student", label: "Student" }
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() =>
                                updateRunner(idx, { discount_type: opt.val })
                              }
                              className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors duration-150 ${
                                r.discount_type === opt.val
                                  ? "bg-abyss text-white border-abyss"
                                  : "bg-paper-50 border-paper-200 text-slate-700 hover:border-slate-400"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        {r.discount_type !== "none" && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-paper-50 border border-paper-200 p-3.5">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Valid ID Number *
                              </label>
                              <input
                                type="text"
                                required
                                value={r.discount_id_number}
                                onChange={(e) =>
                                  updateRunner(idx, {
                                    discount_id_number: e.target.value
                                  })
                                }
                                placeholder="e.g. OSCA / PWD / School ID #"
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Upload ID Photo *
                              </label>
                              <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-400 hover:border-track-600 bg-white cursor-pointer text-xs font-semibold text-slate-800">
                                {r.uploading_discount ? (
                                  <span>Compressing ID...</span>
                                ) : r.discount_id_url ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span className="truncate">
                                      {r.discount_file_name || "ID attached"}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Upload className="w-3.5 h-3.5 text-track-700" />
                                    <span>Upload ID photo</span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => handleDiscountIdSelect(idx, e)}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addRunner}
                className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-slate-300 hover:border-track-600 bg-white hover:bg-paper-50 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150"
              >
                <Plus className="w-4 h-4 text-track-700" />
                Add Another Runner (Group Checkout
                {event.bulk_promo_enabled
                  ? ` · ${buyCount}+1 Promo`
                  : ""}
                )
              </button>
            </div>

            {event.shipping_enabled && !isSelectedVirtualFree && (
              <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-track-700" />
                  <h2 className="font-display font-bold text-2xl text-slate-900">
                    {isHybridVirtual
                      ? "2. Finisher Kit Shipping Region"
                      : "2. Race-Kit Claiming Method"}
                  </h2>
                </div>

                {isHybridVirtual ? (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      Physical finisher kits are shipped nationwide. Select your
                      delivery region below:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {SHIPPING_REGIONS.map((region) => {
                        const rate = getShippingRateForRegion(
                          event.shipping_rates_json,
                          region
                        );
                        const active = shippingRegion === region;
                        return (
                          <label
                            key={region}
                            className={`rounded-xl border p-3 text-center cursor-pointer transition-colors duration-150 ${
                              active
                                ? "bg-indigo-600 text-white border-indigo-600 ring-1 ring-indigo-600"
                                : "bg-white border-paper-200 text-slate-900 hover:border-indigo-300"
                            }`}
                          >
                            <input
                              type="radio"
                              name="virtual_shipping_region"
                              value={region}
                              checked={active}
                              onChange={() => setShippingRegion(region)}
                              className="sr-only"
                            />
                            <span className="block text-xs font-bold">
                              {region}
                            </span>
                            <span
                              className={`block text-sm font-extrabold mt-0.5 tabular-nums ${
                                active ? "text-white" : "text-indigo-700"
                              }`}
                            >
                              {formatPhp(rate)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`rounded-xl border p-4 cursor-pointer transition-colors duration-150 ${
                        claimingMethod === "pickup"
                          ? "bg-track-300/15 border-track-600 ring-1 ring-track-600"
                          : "bg-white border-paper-200 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="claiming_method"
                        checked={claimingMethod === "pickup"}
                        onChange={() => setClaimingMethod("pickup")}
                        className="sr-only"
                      />
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          Booth Pickup
                        </span>
                        <span className="font-extrabold text-emerald-700">
                          ₱0
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Claim your bib &amp; singlet in person at the event
                        claiming booth.
                      </p>
                    </label>

                    <label
                      className={`rounded-xl border p-4 cursor-pointer transition-colors duration-150 ${
                        claimingMethod === "shipping"
                          ? "bg-track-300/15 border-track-600 ring-1 ring-track-600"
                          : "bg-white border-paper-200 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="claiming_method"
                        checked={claimingMethod === "shipping"}
                        onChange={() => setClaimingMethod("shipping")}
                        className="sr-only"
                      />
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          Ship Race Kit
                        </span>
                        <span className="font-extrabold text-slate-900 tabular-nums">
                          +{formatPhp(event.shipping_fee_php ?? 0)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Flat shipping fee for your entire registration/group.
                      </p>
                    </label>
                  </div>
                )}

                {(isHybridVirtual || claimingMethod === "shipping") && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Complete Delivery Address &amp; Landmark *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="House/Unit #, Street, Barangay, City/Municipality, Province, Postal Code"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                    />
                  </div>
                )}
              </section>
            )}

            <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-track-700" />
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  {waiverStepNum}. Digital Waiver &amp; Release
                </h2>
              </div>

              <div className="max-h-56 overflow-y-auto rounded-xl bg-paper-50 border border-paper-200 p-4 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {event.waiver_text?.trim() ||
                  buildDefaultWaiver(event.title, event.event_type)}
              </div>

              {event.refund_policy && event.refund_policy.trim() && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-slate-800 leading-relaxed">
                  <p className="font-semibold text-amber-900 mb-1">Refund &amp; Cancellation Policy</p>
                  <p className="whitespace-pre-line">{event.refund_policy}</p>
                </div>
              )}

              <p className="text-xs text-slate-500">
                By registering you also agree to our{" "}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline font-medium">
                  Terms of Use
                </a>{" "}
                and{" "}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline font-medium">
                  Privacy Notice
                </a>
                .
              </p>

              {event.event_type === "virtual" && (
                <VirtualIntegrityRulesAccordion />
              )}

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={waiverAccepted}
                  onChange={(e) => handleWaiverChange(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-track-700 focus:ring-track-600"
                />
                <span className="text-sm text-slate-800">
                  I have read and agree to the official event waiver and physical fitness declaration.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-track-700 focus:ring-track-600"
                />
                <span className="text-sm text-slate-800">
                  I consent to the collection and processing of my personal data for race registration, verification, and results in accordance with RA 10173 (Philippine Data Privacy Act of 2012) and the{" "}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline font-medium">
                    Privacy Notice
                  </a>
                  .
                </span>
              </label>

              {waiverAccepted && waiverTimestamp && (
                <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Digital signature timestamp recorded: {formatTimestamp(waiverTimestamp)}
                </p>
              )}
            </section>

            {isFreeVirtualTotal ? (
              <section className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 sm:p-6 space-y-2">
                <h2 className="font-display font-bold text-2xl text-emerald-900">
                  {paymentStepNum}. No Payment Required — FREE (₱0)
                </h2>
                <p className="text-sm text-emerald-900">
                  No GCash transfer or receipt screenshot is needed for this Free Digital virtual run entry. Scroll up to the green{" "}
                  <strong>Join Free — No GCash Needed Today</strong> card to register instantly and get your Race Pass right away.
                </p>
              </section>
            ) : (
            <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  {paymentStepNum}. Direct GCash Payment (0% Gateway Fee)
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Send the exact total directly to the race organizer&apos;s GCash account, then upload your receipt screenshot below.
                </p>
              </div>

              <div className="rounded-2xl bg-gcash-soft border border-blue-200 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-center">
                <div className="flex flex-col items-center">
                  {event.gcash_qr_url ? (
                    <img
                      src={event.gcash_qr_url}
                      alt={`GCash QR for ${event.gcash_account_name}`}
                      className="w-44 h-48 object-contain rounded-xl bg-white border border-blue-100 p-1.5"
                    />
                  ) : (
                    <QrCodeCanvas
                      value={`GCASH:${event.gcash_number}|${event.gcash_account_name}|${totalFeePhp}`}
                      size={176}
                    />
                  )}
                </div>

                <div className="space-y-4">
                  <div className="space-y-2 border-b border-blue-200/80 pb-3 text-sm tabular-nums">
                    <div className="flex justify-between text-slate-700">
                      <span>
                        Race fees ({runners.length} runner
                        {runners.length > 1 ? "s" : ""})
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatPhp(
                          totalRaceFeesPhp +
                            totalDiscountSavingsPhp +
                            totalPromoSavingsPhp
                        )}
                      </span>
                    </div>
                    {totalDiscountSavingsPhp > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>
                          Senior / PWD / Student discount ({event.discount_percent}%)
                        </span>
                        <span className="font-semibold">
                          -{formatPhp(totalDiscountSavingsPhp)}
                        </span>
                      </div>
                    )}
                    {totalPromoSavingsPhp > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>
                          {buyCount}+1 Group Promo ({freeSlotsCount} free slot
                          {freeSlotsCount > 1 ? "s" : ""})
                        </span>
                        <span className="font-semibold">
                          -{formatPhp(totalPromoSavingsPhp)}
                        </span>
                      </div>
                    )}
                    {organizerAbsorbsFee ? (
                      <div className="flex justify-between text-emerald-700">
                        <span>Web admin fee</span>
                        <span className="font-semibold">
                          All-in · No extra web fee
                        </span>
                      </div>
                    ) : (
                      <div className="flex justify-between text-slate-700">
                        <span>
                          GenX-Racereg web admin fee ({runners.length} &times;{" "}
                          {formatPhp(event.admin_fee_php)})
                        </span>
                        <span className="font-semibold text-slate-900">
                          {formatPhp(totalAdminFeePhp)}
                        </span>
                      </div>
                    )}
                    {shippingFeePhp > 0 && (
                      <div className="flex justify-between text-slate-700">
                        <span>Race-kit shipping fee</span>
                        <span className="font-semibold text-slate-900">
                          {formatPhp(shippingFeePhp)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-baseline pt-1">
                      <span className="font-bold text-slate-900">
                        Total payable via GCash
                      </span>
                      <span className="font-display font-extrabold text-3xl text-gcash-dark">
                        {formatPhp(totalFeePhp)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <p className="text-xs text-slate-600">
                        Organizer GCash Account
                      </p>
                      <p className="text-base font-bold text-slate-900">
                        {event.gcash_account_name}
                      </p>
                      <p className="text-lg font-extrabold text-gcash-dark tabular-nums">
                        {event.gcash_number}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          copyValue(
                            event.gcash_number.replace(/\s+/g, ""),
                            "number"
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gcash hover:bg-gcash-dark text-white text-xs font-semibold transition-colors duration-150"
                      >
                        {copiedKey === "number" ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === "number"
                          ? "Number copied"
                          : "Copy GCash number"}
                      </button>

                      <button
                        type="button"
                        onClick={() => copyValue(String(totalFeePhp), "amount")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-blue-300 hover:bg-blue-50 text-gcash-dark text-xs font-semibold transition-colors duration-150"
                      >
                        {copiedKey === "amount" ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === "amount"
                          ? "Amount copied"
                          : `Copy exact amount (${formatPhp(totalFeePhp)})`}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-amber-900">
                  Double-check before you send: payments to a wrong GCash account usually cannot be recovered.
                </p>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentConfirmed}
                    onChange={(e) => {
                      setPaymentConfirmed(e.target.checked);
                      setPaymentConfirmedAt(e.target.checked ? new Date().toISOString() : "");
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-400 text-track-600"
                  />
                  <span className="text-xs text-slate-800 leading-relaxed">
                    I confirm that all my details are correct and that I sent exactly {formatPhp(totalFeePhp)} to the
                    GCash account <strong>{event.gcash_account_name}</strong> ({event.gcash_number}) shown above. I
                    understand that GEN-X RUNNING and the organizer are not responsible for payments sent to a wrong or
                    different GCash account.
                  </span>
                </label>
                {paymentConfirmed && paymentConfirmedAt && (
                  <p className="text-[11px] text-slate-600">
                    Confirmation recorded: {formatTimestamp(paymentConfirmedAt)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    GCash Reference Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={gcashRefNo}
                    onChange={(e) => setGcashRefNo(e.target.value)}
                    placeholder="e.g. 9024481120"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-track-600"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Enter the Ref No. printed on your GCash confirmation screen.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    GCash Receipt Screenshot *
                  </label>
                  <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-400 hover:border-track-600 bg-paper-50 cursor-pointer text-sm font-medium text-slate-800 transition-colors duration-150">
                    {uploadingReceipt ? (
                      <span>Compressing image...</span>
                    ) : receiptUrl ? (
                      <>
                        <ImagePlus className="w-4 h-4 text-emerald-600" />
                        <span className="truncate">
                          {receiptFileName || "Receipt attached"} (Replace)
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-track-700" />
                        <span>Upload receipt screenshot</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleReceiptSelect}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {receiptUrl && (
                <div className="flex items-center gap-4 p-3 rounded-xl bg-paper-50 border border-paper-200">
                  <img
                    src={receiptUrl}
                    alt="Uploaded GCash receipt preview"
                    className="w-16 h-20 object-cover rounded-lg border border-slate-200 bg-white"
                  />
                  <div className="text-sm">
                    <p className="font-semibold text-emerald-800">
                      Receipt screenshot attached
                    </p>
                    <p className="text-xs text-slate-500">
                      Compressed automatically for fast mobile upload.
                    </p>
                  </div>
                </div>
              )}
            </section>
            )}

            {submitError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900 flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div
              className={`${
                showStickyBar
                  ? "sticky bottom-2 sm:bottom-3 z-30 shadow-lg"
                  : "relative z-10 shadow-sm"
              } rounded-xl sm:rounded-2xl bg-abyss/95 backdrop-blur-md text-white px-3 py-2 sm:px-5 sm:py-3.5 border border-petroleum-700 flex items-center justify-between gap-2.5 sm:gap-4`}
            >
              <div className="min-w-0 tabular-nums">
                <p className="hidden sm:block text-xs text-slate-300 truncate">
                  {runners.length === 1
                    ? runnerPricing[0]?.cat
                      ? hasApparel
                        ? `${runnerPricing[0].cat.name} · ${
                            event.singlet_enabled === false &&
                            event.finisher_shirt_enabled !== false
                              ? "Finisher Shirt"
                              : "Singlet"
                          } ${runnerPricing[0]?.shirt?.size_code || "TBD"}`
                        : runnerPricing[0].cat.name
                      : hasApparel
                        ? "Select category & shirt size"
                        : "Select category"
                    : `${runners.length} runners in group${
                        freeSlotsCount > 0
                          ? ` · ${freeSlotsCount} free +1 slot`
                          : ""
                      }`}
                </p>
                <p className="sm:hidden text-xs leading-none text-slate-300">
                  Total ({runners.length})
                </p>
                <p className="font-display font-extrabold text-xl sm:text-2xl text-track-300 leading-tight">
                  <span className="hidden sm:inline">Total </span>
                  {isFreeVirtualTotal ? "FREE (₱0)" : formatPhp(totalFeePhp)}
                </p>
                <p className="text-[11px] text-slate-300 leading-tight truncate">
                  {isFreeVirtualTotal ? (
                    "No GCash payment required"
                  ) : (
                    <>
                      {formatPhp(totalRaceFeesPhp)}
                      {organizerAbsorbsFee
                        ? " · All-in · No extra web fee"
                        : totalAdminFeePhp > 0
                          ? ` + ${formatPhp(totalAdminFeePhp)} web fee`
                          : ""}
                      {shippingFeePhp > 0
                        ? ` + ${formatPhp(shippingFeePhp)} shipping`
                        : ""}
                    </>
                  )}
                </p>
              </div>
              <button
                type="submit"
                disabled={
                  submitting ||
                  uploadingReceipt ||
                  anyUploadingDiscount ||
                  isClosed
                }
                className="px-4 py-2 sm:px-6 sm:py-3 rounded-lg sm:rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-bold text-sm sm:text-base transition-colors duration-150 disabled:opacity-50 shrink-0"
              >
                {submitting ? (
                  <>
                    <span className="sm:hidden">Submitting...</span>
                    <span className="hidden sm:inline">
                      Generating QR Race Pass...
                    </span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">Register</span>
                    <span className="hidden sm:inline">
                      Submit registration &amp; get QR pass
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
            )}
          </div>
        )}
      </div>

      {lightboxIndex !== null &&
        event.entitlement_images &&
        event.entitlement_images[lightboxIndex] && (
          <div
            className="fixed inset-0 z-50 bg-abyss/90 backdrop-blur-sm flex flex-col p-4"
            onClick={() => {
              setLightboxIndex(null);
              setLightboxZoomed(false);
            }}
          >
            <div
              className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3 text-white pb-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <p className="font-display font-bold text-lg">
                  {event.entitlement_images[lightboxIndex].label ||
                    "Race Entitlement"}
                </p>
                <p className="text-xs text-slate-300 tabular-nums">
                  {lightboxIndex + 1} of {event.entitlement_images.length}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLightboxZoomed((z) => !z)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-xs font-semibold"
                >
                  {lightboxZoomed ? (
                    <>
                      <ZoomOut className="w-4 h-4" />
                      Fit
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-4 h-4" />
                      Zoom In
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxIndex(null);
                    setLightboxZoomed(false);
                  }}
                  aria-label="Close image preview"
                  className="p-2 rounded-lg bg-petroleum-800 hover:bg-petroleum-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className="relative flex-1 max-w-4xl w-full mx-auto flex items-center justify-center overflow-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={event.entitlement_images[lightboxIndex].image_url}
                alt={
                  event.entitlement_images[lightboxIndex].label ||
                  "Race entitlement"
                }
                onClick={() => setLightboxZoomed((z) => !z)}
                className={`rounded-xl bg-white object-contain transition-transform duration-200 cursor-zoom-in ${
                  lightboxZoomed
                    ? "max-h-none w-auto scale-150 sm:scale-125 cursor-zoom-out"
                    : "max-h-[78vh] w-auto max-w-full"
                }`}
              />

              {event.entitlement_images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous entitlement image"
                    onClick={() => {
                      const total = event.entitlement_images?.length ?? 1;
                      setLightboxZoomed(false);
                      setLightboxIndex((prev) =>
                        prev === null ? 0 : (prev - 1 + total) % total
                      );
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-abyss/80 hover:bg-abyss text-white border border-petroleum-700"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next entitlement image"
                    onClick={() => {
                      const total = event.entitlement_images?.length ?? 1;
                      setLightboxZoomed(false);
                      setLightboxIndex((prev) =>
                        prev === null ? 0 : (prev + 1) % total
                      );
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-abyss/80 hover:bg-abyss text-white border border-petroleum-700"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
    </div>
  );
}
