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
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  getEventAvailability,
  getEventBySlug,
  lookupRacePasses,
  submitRegistration,
  uploadReceiptImage
} from "@/lib/data-service";
import {
  formatEventDate,
  formatPhp,
  formatTimestamp,
  getActiveCategoryPrice,
  isEarlyBirdActive
} from "@/lib/format";
import type {
  EventAvailability,
  EventWithConfig,
  RacePassRecord,
  RunnerGender
} from "@/lib/types";
import { QrCodeCanvas } from "./QrCodeCanvas";
import { RacePassCard } from "./RacePassCard";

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

  const [categoryId, setCategoryId] = useState("");
  const [shirtSizeId, setShirtSizeId] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<RunnerGender>("Male");
  const [birthdate, setBirthdate] = useState("");
  const [clubName, setClubName] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");

  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [waiverTimestamp, setWaiverTimestamp] = useState("");

  const [gcashRefNo, setGcashRefNo] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptFileName, setReceiptFileName] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"" | "number" | "amount">("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdPass, setCreatedPass] = useState<RacePassRecord | null>(null);

  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState<RacePassRecord[] | null>(
    null
  );
  const [lookupError, setLookupError] = useState("");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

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
    if (!categoryId) {
      const firstAvailable = event.categories.find(
        (c) => (catAvailMap.get(c.id) ?? c.slot_cap) > 0
      );
      if (firstAvailable) setCategoryId(firstAvailable.id);
    }
    if (!shirtSizeId) {
      const firstShirt = event.shirt_sizes.find(
        (s) => (shirtAvailMap.get(s.id) ?? s.stock_cap) > 0
      );
      if (firstShirt) setShirtSizeId(firstShirt.id);
    }
  }, [event, categoryId, shirtSizeId, catAvailMap, shirtAvailMap]);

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

  const selectedCategory = event.categories.find((c) => c.id === categoryId);
  const selectedShirt = event.shirt_sizes.find((s) => s.id === shirtSizeId);
  const earlyBirdActive = isEarlyBirdActive(event.early_bird_until);
  const priceInfo = selectedCategory
    ? getActiveCategoryPrice(selectedCategory, event.early_bird_until)
    : { feePhp: 0, tier: "regular" as const };
  const totalFeePhp = selectedCategory
    ? priceInfo.feePhp + event.admin_fee_php
    : 0;

  const isClosed = event.status !== "published";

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");

    if (isClosed) {
      setSubmitError("Registration for this race is currently closed.");
      return;
    }
    if (!selectedCategory) {
      setSubmitError("Please choose an available race category.");
      return;
    }
    if (!selectedShirt) {
      setSubmitError("Please select an available singlet size.");
      return;
    }
    if (!waiverAccepted || !waiverTimestamp) {
      setSubmitError("You must accept the Digital Waiver before submitting.");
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
      const pass = await submitRegistration({
        event_id: event.id,
        category_id: selectedCategory.id,
        shirt_size_id: selectedShirt.id,
        full_name: fullName,
        email,
        phone,
        gender,
        birthdate,
        club_name: clubName,
        emergency_contact_name: emergencyName,
        emergency_contact_phone: emergencyPhone,
        gcash_ref_no: gcashRefNo.trim(),
        receipt_url: receiptUrl,
        waiver_accepted: true,
        waiver_accepted_at: waiverTimestamp
      });
      setCreatedPass(pass);
      if (typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          `/r/${event.slug}/pass/${pass.registration_code}`
        );
      }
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
    <div className="flex flex-col pb-24 sm:pb-14">
      <section className="relative bg-abyss text-white">
        <div className="relative h-60 sm:h-80 w-full overflow-hidden">
          <img
            src={event.poster_url || "/images/event-tagaytay-sunrise.jpg"}
            alt={event.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-abyss via-abyss/60 to-abyss/20" />
          <div className="absolute bottom-0 left-0 right-0 max-w-4xl mx-auto px-4 sm:px-6 pb-6">
            <h1 className="font-display font-extrabold text-4xl sm:text-5xl tracking-tight text-white leading-[0.98]">
              {event.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-track-300 shrink-0" />
                {formatEventDate(event.event_date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-track-300 shrink-0" />
                {event.venue}, {event.city}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-petroleum-900 border-t border-petroleum-800">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5 text-sm">
              <p className="text-slate-200">
                Organized by{" "}
                <span className="font-semibold text-white">
                  {event.organizer_name}
                </span>
                {event.organizer_contact ? ` · ${event.organizer_contact}` : ""}
              </p>
              {event.gun_start_note && (
                <p className="text-xs text-track-300">{event.gun_start_note}</p>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Event view"
              className="inline-flex p-1 rounded-xl bg-abyss border border-petroleum-700 self-start sm:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "register"}
                onClick={() => setActiveTab("register")}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors duration-150 ${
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
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors duration-150 ${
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
        ) : createdPass ? (
          <div className="space-y-6">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-emerald-950">
                  Registration received! Your QR Race Pass is ready.
                </h2>
                <p className="text-sm text-emerald-900">
                  Bookmark this pass or save the QR image. The organizer will verify your GCash Ref # ({createdPass.gcash_ref_no}) and assign your official bib number.
                </p>
              </div>
            </div>

            <RacePassCard pass={createdPass} showEventLink={false} />

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setCreatedPass(null);
                  setGcashRefNo("");
                  setReceiptUrl("");
                  setReceiptFileName("");
                  setWaiverAccepted(false);
                  setWaiverTimestamp("");
                  if (typeof window !== "undefined") {
                    window.history.replaceState(null, "", `/r/${event.slug}`);
                  }
                }}
                className="text-sm font-semibold text-track-700 hover:text-abyss transition-colors duration-150"
              >
                Register another runner
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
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

            {isClosed && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-950 flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                Registration for this race is closed. Use the My Race Pass tab to check existing entries.
              </div>
            )}

            <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  1. Distance Category &amp; Singlet Size
                </h2>
                {earlyBirdActive && event.early_bird_until && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-track-700">
                    <Sparkles className="w-3.5 h-3.5" />
                    Early bird until {formatEventDate(event.early_bird_until)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {event.categories.map((cat) => {
                  const remaining = catAvailMap.get(cat.id) ?? cat.slot_cap;
                  const soldOut = remaining <= 0;
                  const selected = categoryId === cat.id && !soldOut;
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
                        name="category"
                        value={cat.id}
                        disabled={soldOut}
                        checked={selected}
                        onChange={() => setCategoryId(cat.id)}
                        className="sr-only"
                      />
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-base font-bold text-slate-900">
                            {cat.name}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {cat.inclusions}
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-lg font-extrabold text-slate-900">
                            {formatPhp(activePrice.feePhp)}
                          </p>
                          {activePrice.tier === "early_bird" &&
                            cat.regular_fee_php > cat.early_bird_fee_php && (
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

              <div className="pt-2 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-900">
                    Event Singlet Size
                  </p>
                  <p className="text-xs text-slate-500">
                    Live inventory per size
                  </p>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {event.shirt_sizes.map((shirt) => {
                    const remaining =
                      shirtAvailMap.get(shirt.id) ?? shirt.stock_cap;
                    const soldOut = remaining <= 0;
                    const selected = shirtSizeId === shirt.id && !soldOut;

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
                          name="shirt_size"
                          value={shirt.id}
                          disabled={soldOut}
                          checked={selected}
                          onChange={() => setShirtSizeId(shirt.id)}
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
            </section>

            <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-track-700" />
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  2. Runner Information
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Full Name (for Bib &amp; Race Pass) *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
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
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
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
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0917 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Gender *
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as RunnerGender)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-track-600"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Birthdate *
                  </label>
                  <input
                    type="date"
                    required
                    value={birthdate}
                    onChange={(e) => setBirthdate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Running Club / Team (optional)
                  </label>
                  <input
                    type="text"
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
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
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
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
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="0918 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-track-700" />
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  3. Digital Waiver &amp; Release
                </h2>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-xl bg-paper-50 border border-paper-200 p-4 text-sm text-slate-700 leading-relaxed">
                {event.waiver_text}
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={waiverAccepted}
                  onChange={(e) => handleWaiverChange(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-track-700 focus:ring-track-600"
                />
                <span className="text-sm text-slate-800">
                  I have read and agree to the official event waiver, physical fitness declaration, and RA 10173 Data Privacy notice.
                </span>
              </label>

              {waiverAccepted && waiverTimestamp && (
                <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Digital signature timestamp recorded: {formatTimestamp(waiverTimestamp)}
                </p>
              )}
            </section>

            <section className="rounded-2xl bg-white border border-paper-200 p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  4. Direct GCash Payment (0% Gateway Fee)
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
                        Race fee ({selectedCategory?.name || "Select distance"})
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatPhp(priceInfo.feePhp)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>GenX-Racereg web admin fee</span>
                      <span className="font-semibold text-slate-900">
                        {formatPhp(event.admin_fee_php)}
                      </span>
                    </div>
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

            {submitError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900 flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="sticky bottom-2 sm:bottom-3 z-30 rounded-xl sm:rounded-2xl bg-abyss/95 backdrop-blur-md text-white px-3 py-2 sm:px-5 sm:py-3.5 shadow-lg border border-petroleum-700 flex items-center justify-between gap-2.5 sm:gap-4">
              <div className="min-w-0 tabular-nums">
                <p className="hidden sm:block text-xs text-slate-300 truncate">
                  {selectedCategory
                    ? `${selectedCategory.name} · Singlet ${
                        selectedShirt?.size_code || "TBD"
                      }`
                    : "Select category & singlet size"}
                </p>
                <p className="sm:hidden text-xs leading-none text-slate-300">
                  Total
                </p>
                <p className="font-display font-extrabold text-xl sm:text-2xl text-track-300 leading-tight">
                  <span className="hidden sm:inline">Total </span>
                  {formatPhp(totalFeePhp)}
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting || uploadingReceipt || isClosed}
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
