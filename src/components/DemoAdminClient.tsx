"use client";

import {
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Gift,
  HelpCircle,
  KeyRound,
  PackageCheck,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AdminTourWalkthrough,
  hasCompletedAdminTour
} from "@/components/AdminTourWalkthrough";
import {
  createInitialDemoClocks,
  DemoScannerSimulator,
  type DemoClockState,
  type DemoFinishResult
} from "@/components/DemoScannerSimulator";
import { DemoVirtualAdmin } from "@/components/DemoVirtualAdmin";
import { EventQrCard } from "@/components/EventQrCard";
import { ReminderTemplatesCard } from "@/components/ReminderTemplatesCard";
import { createDemoAdminFixtures } from "@/lib/demo-admin-fixtures";
import { formatEventDate, formatPhp, formatTimestamp } from "@/lib/format";
import type {
  ComplimentaryKitRecord,
  PhotoLink,
  RegistrationRecord
} from "@/lib/types";

const QUICK_REJECTION_REASONS = [
  "GCash reference number does not match statement",
  "Blurry or cropped GCash receipt screenshot",
  "Incorrect total amount sent",
  "Duplicate GCash reference number"
];

const COMP_REASONS = [
  "Sponsor / VIP",
  "Media / Photographer",
  "Volunteer / Crew",
  "Raffle / Giveaway",
  "LGU / Partner"
];

function generateNextBib(
  prefix: string,
  registrations: RegistrationRecord[],
  categoryId: string
): string {
  const existing = registrations.filter(
    (r) => r.category_id === categoryId && r.bib_number
  ).length;
  return `${prefix}-${String(existing + 1).padStart(3, "0")}`;
}

export function DemoAdminClient() {
  const [tourOpen, setTourOpen] = useState(false);
  const [initial] = useState(() => createDemoAdminFixtures());

  useEffect(() => {
    if (!hasCompletedAdminTour()) {
      const id = window.setTimeout(() => setTourOpen(true), 450);
      return () => window.clearTimeout(id);
    }
  }, []);
  const [event] = useState(initial.event);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>(
    initial.registrations
  );
  const [compKits, setCompKits] = useState<ComplimentaryKitRecord[]>(
    initial.compKits
  );
  const [photoLinks, setPhotoLinks] = useState<PhotoLink[]>(initial.photoLinks);
  const [crewPin, setCrewPin] = useState(initial.crewPin);
  const [showPin, setShowPin] = useState(false);

  const [tab, setTab] = useState<"registrations" | "scanner" | "inventory">(
    "registrations"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected" | "claimed"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [shirtFilter, setShirtFilter] = useState("all");

  const [inspectReg, setInspectReg] = useState<RegistrationRecord | null>(null);
  const [bibInput, setBibInput] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [toast, setToast] = useState("");
  const [copiedSlug, setCopiedSlug] = useState(false);
  const [organizerAbsorbsFee, setOrganizerAbsorbsFee] = useState(false);
  const [demoFormat, setDemoFormat] = useState<"regular" | "virtual">("regular");
  const [virtualResetNonce, setVirtualResetNonce] = useState(0);

  // Mock Scanner & Finish-Line Timer (lifted so Reset Demo resets everything)
  const [clocks, setClocks] = useState<Record<string, DemoClockState>>(() =>
    createInitialDemoClocks(initial.event)
  );
  const [finishResults, setFinishResults] = useState<DemoFinishResult[]>([]);

  // Mock Comp Kits form
  const [showCompForm, setShowCompForm] = useState(false);
  const [compName, setCompName] = useState("");
  const [compReason, setCompReason] = useState(COMP_REASONS[0]);
  const [compSize, setCompSize] = useState("M");

  // Mock Photos & Results UI
  const [newPhotoLabel, setNewPhotoLabel] = useState("");
  const [newPhotoUrl, setNewPhotoUrl] = useState("");
  const [simulatedResultsCount, setSimulatedResultsCount] = useState(3);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 3200);
  };

  const resetDemo = () => {
    const fresh = createDemoAdminFixtures();
    setRegistrations(fresh.registrations);
    setCompKits(fresh.compKits);
    setPhotoLinks(fresh.photoLinks);
    setCrewPin(fresh.crewPin);
    setVirtualResetNonce((n) => n + 1);
    setOrganizerAbsorbsFee(false);
    setShowPin(false);
    setInspectReg(null);
    setClocks(createInitialDemoClocks(fresh.event));
    setFinishResults([]);
    setSearchQuery("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setShirtFilter("all");
    setShowCompForm(false);
    setSimulatedResultsCount(3);
    showToast("Demo reset — runners, claims, clocks & results cleared.");
  };

  const stats = useMemo(() => {
    const pending = registrations.filter((r) => r.status === "pending").length;
    const approved = registrations.filter((r) => r.status === "approved").length;
    const claimed = registrations.filter((r) => r.kit_claimed).length;
    const adminFee = event.admin_fee_php;
    const feeDue = approved * adminFee;
    return { pending, approved, claimed, adminFee, feeDue };
  }, [registrations, event.admin_fee_php]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((r) => {
      if (statusFilter === "claimed") {
        if (!r.kit_claimed) return false;
      } else if (statusFilter !== "all" && r.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== "all" && r.category_id !== categoryFilter) {
        return false;
      }
      if (shirtFilter !== "all" && r.shirt_size_id !== shirtFilter) {
        return false;
      }
      if (!q) return true;
      return [
        r.full_name,
        r.registration_code,
        r.bib_number ?? "",
        r.gcash_ref_no,
        r.email
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [registrations, searchQuery, statusFilter, categoryFilter, shirtFilter]);

  const shirtStockSummary = useMemo(() => {
    return event.shirt_sizes.map((s) => {
      const reserved = registrations.filter(
        (r) => r.shirt_size_id === s.id && r.status !== "rejected"
      ).length;
      const claimed = registrations.filter(
        (r) => r.shirt_size_id === s.id && r.kit_claimed
      ).length;
      return {
        ...s,
        reserved,
        claimed,
        remaining: Math.max(0, s.stock_cap - reserved)
      };
    });
  }, [event.shirt_sizes, registrations]);

  const openInspector = (reg: RegistrationRecord) => {
    const cat = event.categories.find((c) => c.id === reg.category_id);
    const defaultBib =
      reg.bib_number ||
      generateNextBib(cat?.bib_prefix || "RUN", registrations, reg.category_id);
    setInspectReg(reg);
    setBibInput(defaultBib);
    setRejectReason(reg.rejection_reason ?? "");
  };

  const handleApprove = (reg: RegistrationRecord, bib: string) => {
    if (reg.kit_claimed) return;
    const assignedBib = bib.trim() || reg.bib_number || "RUN-001";
    const now = new Date().toISOString();
    const updated: RegistrationRecord = {
      ...reg,
      status: "approved",
      bib_number: assignedBib,
      rejection_reason: null,
      approved_at: now,
      approved_by: "demo-organizer",
      updated_at: now
    };
    setRegistrations((prev) => prev.map((r) => (r.id === reg.id ? updated : r)));
    setInspectReg(updated);
    showToast(`Approved ${reg.full_name} · Bib ${assignedBib} (demo only).`);
  };

  const handleReject = (reg: RegistrationRecord) => {
    if (reg.kit_claimed) return;
    const reason =
      rejectReason.trim() || "GCash payment could not be verified (demo).";
    const now = new Date().toISOString();
    const updated: RegistrationRecord = {
      ...reg,
      status: "rejected",
      bib_number: null,
      rejection_reason: reason,
      kit_claimed: false,
      kit_claimed_at: null,
      updated_at: now
    };
    setRegistrations((prev) => prev.map((r) => (r.id === reg.id ? updated : r)));
    setInspectReg(updated);
    showToast(`Rejected ${reg.full_name} — singlet stock released (demo only).`);
  };

  const handleToggleClaimed = (reg: RegistrationRecord) => {
    if (reg.status !== "approved") return;
    const nextClaimed = !reg.kit_claimed;
    const now = new Date().toISOString();
    const updated: RegistrationRecord = {
      ...reg,
      kit_claimed: nextClaimed,
      kit_claimed_at: nextClaimed ? now : null,
      updated_at: now
    };
    setRegistrations((prev) => prev.map((r) => (r.id === reg.id ? updated : r)));
    if (inspectReg?.id === reg.id) setInspectReg(updated);
    showToast(
      nextClaimed
        ? `Kit marked Claimed for ${reg.full_name} (demo only).`
        : `Kit claim undone for ${reg.full_name} (demo only).`
    );
  };

  const handleRandomizePin = () => {
    const next = String(Math.floor(1000 + Math.random() * 9000));
    setCrewPin(next);
    setShowPin(true);
    showToast(`Crew PIN updated to ${next} (in-memory demo).`);
  };

  const handleCopyLink = async () => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/r/${event.slug}`
        : `https://reg.genxrunning.com/r/${event.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(true);
      setTimeout(() => setCopiedSlug(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleAddCompKit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) return;
    const item: ComplimentaryKitRecord = {
      id: `demo-comp-${Date.now()}`,
      event_id: event.id,
      recipient_name: compName.trim(),
      category_name: event.categories[0]?.name ?? "5K Fun Run",
      singlet_size: compSize,
      finisher_shirt_size: compSize,
      extra_items: "",
      bib_number: `VIP-${String(compKits.length + 1).padStart(3, "0")}`,
      reason: compReason,
      notes: "Added in interactive demo",
      claimed: false,
      claimed_at: null,
      created_at: new Date().toISOString()
    };
    setCompKits((prev) => [item, ...prev]);
    setCompName("");
    setShowCompForm(false);
    showToast(`Added complimentary kit for ${item.recipient_name}.`);
  };

  const handleAddPhotoLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhotoLabel.trim() || !newPhotoUrl.trim()) return;
    setPhotoLinks((prev) => [
      ...prev,
      { label: newPhotoLabel.trim(), url: newPhotoUrl.trim(), logo_url: "" }
    ]);
    setNewPhotoLabel("");
    setNewPhotoUrl("");
    showToast("Photo album link added (demo preview only).");
  };

  const claimPct =
    stats.approved > 0 ? Math.round((stats.claimed / stats.approved) * 100) : 0;

  return (
    <div className="min-h-screen bg-paper-50">
      {/* Sticky Top Demo Banner (desktop only so mobile keeps full screen height) */}
      <div className="relative md:sticky md:top-16 z-30 bg-amber-400 text-abyss border-b border-amber-500 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] sm:text-sm font-extrabold tracking-tight">
            INTERACTIVE DEMO — Sample data only · Changes reset on refresh
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={resetDemo}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-white/90 hover:bg-white text-abyss text-xs font-bold border border-amber-600/30 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo
            </button>
            <Link
              href="/onboard"
              className="inline-flex items-center gap-1.5 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-lg bg-abyss hover:bg-petroleum-900 text-track-300 text-xs font-extrabold transition-colors"
            >
              Launch My Race (₱0 Upfront)
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {toast && (
          <div className="fixed bottom-4 right-4 z-50 rounded-xl bg-abyss text-white px-4 py-3 text-xs sm:text-sm font-semibold shadow-lg border border-petroleum-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-track-300 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Demo Format Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Demo format switcher"
            className="inline-flex rounded-xl bg-white border border-paper-200 p-1 shadow-sm"
          >
            <button
              type="button"
              role="tab"
              aria-selected={demoFormat === "regular"}
              onClick={() => setDemoFormat("regular")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                demoFormat === "regular"
                  ? "bg-abyss text-white"
                  : "text-slate-600 hover:text-slate-900 hover:bg-paper-50"
              }`}
            >
              Regular In-Person Demo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={demoFormat === "virtual"}
              onClick={() => setDemoFormat("virtual")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                demoFormat === "virtual"
                  ? "bg-indigo-700 text-white"
                  : "text-slate-600 hover:text-slate-900 hover:bg-paper-50"
              }`}
            >
              Virtual Run Demo
            </button>
          </div>
          <p className="text-xs text-slate-500">
            {demoFormat === "virtual"
              ? "Viewing simulated Virtual Challenge dashboard (client-side only)."
              : "Viewing simulated In-Person Race dashboard (client-side only)."}
          </p>
        </div>

        {demoFormat === "virtual" ? (
          <DemoVirtualAdmin
            resetNonce={virtualResetNonce}
            onShowToast={showToast}
          />
        ) : (
          <>
        {/* Event Header Card */}
        <div
          data-tour="event-kpis"
          className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display font-bold text-3xl text-slate-900 truncate">
                {event.title}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                Published (Demo)
              </span>
            </div>
            <p className="text-sm text-slate-600 truncate">
              {formatEventDate(event.event_date)} · {event.venue}, {event.city} ·{" "}
              {organizerAbsorbsFee
                ? "All-in price · no extra web fee"
                : `${formatPhp(event.admin_fee_php)} flat web fee`}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">
                Fee Mode Preview:
              </span>
              <div className="inline-flex rounded-lg border border-paper-200 bg-paper-50 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setOrganizerAbsorbsFee(false)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    !organizerAbsorbsFee
                      ? "bg-white text-abyss shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Runner Pays (+{formatPhp(event.admin_fee_php)})
                </button>
                <button
                  type="button"
                  onClick={() => setOrganizerAbsorbsFee(true)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    organizerAbsorbsFee
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All-in (Organizer Absorbs)
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-paper-200 bg-white hover:bg-paper-100 text-slate-700 text-xs font-bold transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-track-700" />
              Quick Guide
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-sm font-semibold transition-colors"
            >
              {copiedSlug ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              {copiedSlug ? "Link copied" : `Copy /r/${event.slug}`}
            </button>
            <Link
              href={`/r/${event.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-semibold transition-colors"
            >
              View race page
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Live KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white border border-paper-200 p-4">
            <p className="text-xs font-medium text-slate-500">Pending Review</p>
            <p className="font-display font-extrabold text-3xl text-amber-600 tabular-nums mt-1">
              {stats.pending}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-paper-200 p-4">
            <p className="text-xs font-medium text-slate-500">Approved Runners</p>
            <p className="font-display font-extrabold text-3xl text-emerald-700 tabular-nums mt-1">
              {stats.approved}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-paper-200 p-4">
            <p className="text-xs font-medium text-slate-500">Kits Claimed</p>
            <p className="font-display font-extrabold text-3xl text-track-700 tabular-nums mt-1">
              {stats.claimed} / {stats.approved}
            </p>
          </div>
          <div className="rounded-2xl bg-abyss text-white p-4">
            <p className="text-xs text-slate-300">
              Web Admin Fee Due ({stats.approved} × {formatPhp(stats.adminFee)})
            </p>
            <p className="font-display font-extrabold text-3xl text-track-300 tabular-nums mt-1">
              {formatPhp(stats.feeDue)}
            </p>
          </div>
        </div>

        {/* Mock Crew PIN & Live Progress Card */}
        <div
          data-tour="crew-pin"
          className="rounded-2xl bg-abyss text-white border border-petroleum-800 p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-5 h-5 text-track-300 mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display font-bold text-xl">
                  Crew QR Scanner PIN (Demo)
                </h2>
                <p className="text-xs text-slate-300">
                  Share this temporary PIN with race-day volunteers so they can
                  scan QR passes at <code>/scan</code> without admin access.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="px-3 py-1.5 rounded-lg bg-petroleum-900 border border-petroleum-700 font-mono font-extrabold text-lg text-track-300 tracking-widest tabular-nums">
                {showPin ? crewPin : "••••"}
              </span>
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-xs font-semibold"
              >
                {showPin ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                {showPin ? "Hide" : "Show"}
              </button>
              <button
                type="button"
                onClick={handleRandomizePin}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-track-400 hover:bg-track-300 text-abyss text-xs font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Randomize
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
              <span>Live Kit-Claiming Progress</span>
              <span className="font-bold text-track-300">
                {stats.claimed} / {stats.approved} ({claimPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-petroleum-800 overflow-hidden">
              <div
                className="h-full bg-track-400 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${Math.min(1, claimPct / 100)})` }}
              />
            </div>
          </div>
        </div>

        {/* Complimentary Race Kits (Mock In-Memory) */}
        <div
          data-tour="slots-stock"
          className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Gift className="w-5 h-5 text-track-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  Complimentary Race Kits (₱0 · Non-Billed)
                </h3>
                <p className="text-xs text-slate-500">
                  Track VIP, sponsor, media, crew, and giveaway kits separately
                  from paid registrations and {formatPhp(event.admin_fee_php)}{" "}
                  web fee billing.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-700 tabular-nums">
                {compKits.filter((k) => k.claimed).length} / {compKits.length}{" "}
                released
              </span>
              <button
                type="button"
                onClick={() => setShowCompForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-abyss hover:bg-petroleum-900 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                {showCompForm ? "Cancel" : "Add Comp Kit"}
              </button>
            </div>
          </div>

          {showCompForm && (
            <form
              onSubmit={handleAddCompKit}
              className="rounded-xl bg-paper-50 border border-paper-200 p-4 flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                required
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder="Recipient Name *"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              />
              <select
                value={compReason}
                onChange={(e) => setCompReason(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {COMP_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                value={compSize}
                onChange={(e) => setCompSize(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {event.shirt_sizes.map((s) => (
                  <option key={s.id} value={s.size_code}>
                    {s.size_code}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold shrink-0"
              >
                Save Kit
              </button>
            </form>
          )}

          <div className="space-y-2">
            {compKits.map((kit) => (
              <div
                key={kit.id}
                className="rounded-xl bg-paper-50 border border-paper-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCompKits((prev) =>
                        prev.map((k) =>
                          k.id === kit.id
                            ? {
                                ...k,
                                claimed: !k.claimed,
                                claimed_at: !k.claimed
                                  ? new Date().toISOString()
                                  : null
                              }
                            : k
                        )
                      )
                    }
                    className="text-emerald-600 hover:text-emerald-700 shrink-0"
                    aria-label={
                      kit.claimed ? "Mark unclaimed" : "Mark released"
                    }
                  >
                    {kit.claimed ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">
                      {kit.recipient_name}{" "}
                      <span className="font-normal text-slate-500">
                        · {kit.reason}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {kit.category_name} · Singlet {kit.singlet_size} · Bib{" "}
                      {kit.bib_number}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      kit.claimed
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {kit.claimed ? "Released" : "Pending"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCompKits((prev) => prev.filter((k) => k.id !== kit.id))
                    }
                    aria-label="Remove complimentary kit"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reused Pure Client Components */}
        <div data-tour="promote-tools" className="space-y-6">
          <ReminderTemplatesCard event={event} registrations={registrations} />

          <EventQrCard
            slug={event.slug}
            title={event.title}
            eventDate={event.event_date}
            city={event.city}
            organizerName={event.organizer_name}
          />
        </div>

        {/* Simulated Photos & CSV Results UI */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Camera className="w-5 h-5 text-track-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  Event Photos (Simulated)
                </h3>
                <p className="text-xs text-slate-500">
                  Link photographer Google Drive or Facebook albums without
                  consuming storage.
                </p>
              </div>
            </div>
            <form onSubmit={handleAddPhotoLink} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newPhotoLabel}
                onChange={(e) => setNewPhotoLabel(e.target.value)}
                placeholder="Album label"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="url"
                value={newPhotoUrl}
                onChange={(e) => setNewPhotoUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                disabled={!newPhotoLabel.trim() || !newPhotoUrl.trim()}
                className="px-3 py-2 rounded-lg bg-abyss text-white text-xs font-bold disabled:opacity-40"
              >
                Add
              </button>
            </form>
            <div className="space-y-1.5">
              {photoLinks.map((p, i) => (
                <div
                  key={`${p.label}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-paper-50 border border-paper-200 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-slate-800 truncate">
                    {p.label}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPhotoLinks((prev) => prev.filter((_, idx) => idx !== i))
                    }
                    className="text-slate-400 hover:text-rose-600"
                    aria-label="Remove photo link"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Trophy className="w-5 h-5 text-track-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  Race Results CSV (Simulated)
                </h3>
                <p className="text-xs text-slate-500">
                  Upload a timing CSV after race day to publish searchable
                  results and Finisher Cards.
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-paper-50 border border-dashed border-slate-300 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  <strong className="tabular-nums">
                    {simulatedResultsCount}
                  </strong>{" "}
                  sample finishers loaded (in-memory)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSimulatedResultsCount((c) => c + 12);
                  showToast("Simulated CSV import: +12 finisher rows added.");
                }}
                className="px-3.5 py-2 rounded-lg bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold"
              >
                Simulate CSV Upload
              </button>
            </div>
          </div>
        </div>

        {/* Main Workspace Tabs */}
        <div
          data-tour="verify-receipts"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div
            role="tablist"
            aria-label="Demo organizer tools"
            className="inline-flex p-1 rounded-xl bg-white border border-paper-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "registrations"}
              onClick={() => setTab("registrations")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                tab === "registrations"
                  ? "bg-abyss text-track-300"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="w-4 h-4" />
              Registrations
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "scanner"}
              onClick={() => setTab("scanner")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                tab === "scanner"
                  ? "bg-abyss text-track-300"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <QrCode className="w-4 h-4" />
              QR Kit Scanner
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "inventory"}
              onClick={() => setTab("inventory")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                tab === "inventory"
                  ? "bg-abyss text-track-300"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <PackageCheck className="w-4 h-4" />
              Singlet Stock
            </button>
          </div>
        </div>

        {/* Registrations Tab */}
        {tab === "registrations" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-paper-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, code, or bib"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as typeof statusFilter)
                }
                aria-label="Filter by status"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="all">
                  All statuses ({registrations.length})
                </option>
                <option value="pending">Pending ({stats.pending})</option>
                <option value="approved">Approved ({stats.approved})</option>
                <option value="claimed">Kit Claimed ({stats.claimed})</option>
                <option value="rejected">Rejected</option>
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="all">All categories</option>
                {event.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={shirtFilter}
                onChange={(e) => setShirtFilter(e.target.value)}
                aria-label="Filter by singlet size"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="all">All singlet sizes</option>
                {event.shirt_sizes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.size_code}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl bg-white border border-paper-200 overflow-x-auto">
              <table className="w-full text-sm text-left min-w-[680px]">
                <thead className="bg-paper-50 border-b border-paper-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Runner</th>
                    <th className="py-3 px-4 font-semibold">Category &amp; Size</th>
                    <th className="py-3 px-4 font-semibold">GCash Ref #</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-200">
                  {filteredRegistrations.map((reg) => (
                    <tr key={reg.id} className="hover:bg-paper-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">
                          {reg.full_name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {reg.registration_code} · Bib{" "}
                          {reg.bib_number || "Pending"}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">
                          {reg.category_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Singlet {reg.shirt_size_code}
                        </p>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <p className="font-semibold text-slate-900">
                          {reg.gcash_ref_no}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatPhp(reg.total_fee_php)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            reg.kit_claimed
                              ? "bg-track-100 text-track-800 border border-track-300"
                              : reg.status === "approved"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : reg.status === "rejected"
                              ? "bg-rose-50 text-rose-800 border border-rose-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {reg.kit_claimed
                            ? "Kit Claimed"
                            : reg.status === "approved"
                            ? "Approved"
                            : reg.status === "rejected"
                            ? "Rejected"
                            : "Pending Review"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {reg.status === "approved" && (
                          <button
                            type="button"
                            onClick={() => handleToggleClaimed(reg)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-paper-100 text-xs font-semibold text-slate-700"
                          >
                            {reg.kit_claimed ? "Undo Claim" : "Mark Claimed"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openInspector(reg)}
                          className="px-3 py-1.5 rounded-lg bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRegistrations.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-sm text-slate-500"
                      >
                        No sample runners match your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Interactive Kit Claiming & Finish-Line Timer Simulator */}
        {tab === "scanner" && (
          <DemoScannerSimulator
            event={event}
            registrations={registrations}
            onToggleClaimed={handleToggleClaimed}
            onInspectRunner={openInspector}
            clocks={clocks}
            setClocks={setClocks}
            finishResults={finishResults}
            setFinishResults={setFinishResults}
            onNotify={showToast}
          />
        )}

        {/* Live Singlet Stock Tab */}
        {tab === "inventory" && (
          <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
            <div>
              <h3 className="font-display font-bold text-2xl text-slate-900">
                Live Singlet Stock (Demo)
              </h3>
              <p className="text-xs text-slate-500">
                Approve or reject runners in the Registrations tab and watch
                these stock bars update instantly.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {shirtStockSummary.map((s) => {
                const pct =
                  s.stock_cap > 0
                    ? Math.min(100, Math.round((s.reserved / s.stock_cap) * 100))
                    : 0;
                return (
                  <div
                    key={s.id}
                    className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-extrabold text-xl text-slate-900">
                        {s.size_code}
                      </span>
                      <span className="text-xs font-bold text-track-700 tabular-nums">
                        {s.remaining} left of {s.stock_cap}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-paper-200 overflow-hidden">
                      <div
                        className="h-full bg-track-600 transition-transform duration-200 origin-left"
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Reserved: {s.reserved} · Claimed: {s.claimed}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
          </>
        )}
      </div>

      {/* Inspect Modal (Matches real /admin Inspect modal) */}
      {inspectReg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspect sample GCash payment receipt"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-xl border border-paper-200">
            <div className="sticky top-0 bg-white border-b border-paper-200 px-5 py-4 flex items-center justify-between gap-4 z-10">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display font-bold text-2xl text-slate-900">
                    {inspectReg.full_name}
                  </h3>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      inspectReg.kit_claimed
                        ? "bg-track-100 text-track-800 border border-track-300"
                        : inspectReg.status === "approved"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : inspectReg.status === "rejected"
                        ? "bg-rose-50 text-rose-800 border border-rose-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {inspectReg.kit_claimed
                      ? "Kit Claimed"
                      : inspectReg.status === "approved"
                      ? "Approved"
                      : inspectReg.status === "rejected"
                      ? "Rejected"
                      : "Pending Review"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                  {inspectReg.registration_code} · Registered{" "}
                  {formatTimestamp(inspectReg.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectReg(null)}
                aria-label="Close receipt modal"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-paper-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="min-w-0 w-full rounded-xl bg-paper-50 border border-paper-200 p-3 flex flex-col items-center justify-center min-h-[280px]">
                <img
                  src={inspectReg.receipt_url}
                  alt={`Sample GCash receipt for ${inspectReg.full_name}`}
                  className="block w-full h-auto min-h-[240px] max-h-[480px] object-contain rounded-lg bg-white"
                />
              </div>

              <div className="min-w-0 space-y-4">
                <div className="rounded-xl bg-gcash-soft border border-blue-200 p-4 space-y-1 tabular-nums">
                  <p className="text-xs text-gcash-dark font-semibold">
                    Sample GCash Reference &amp; Total
                  </p>
                  <p className="text-xl font-extrabold text-slate-900">
                    {inspectReg.gcash_ref_no}
                  </p>
                  <p className="text-sm text-slate-700">
                    Runner total:{" "}
                    <span className="font-bold text-slate-900">
                      {formatPhp(
                        organizerAbsorbsFee
                          ? Math.max(
                              0,
                              inspectReg.total_fee_php -
                                inspectReg.admin_fee_php
                            )
                          : inspectReg.total_fee_php
                      )}
                    </span>{" "}
                    ({formatPhp(inspectReg.race_fee_php)}
                    {organizerAbsorbsFee
                      ? " · all-in"
                      : ` + ${formatPhp(inspectReg.admin_fee_php)} web fee`}
                    {(inspectReg.shipping_fee_php ?? 0) > 0
                      ? ` + ${formatPhp(inspectReg.shipping_fee_php ?? 0)} shipping`
                      : ""}
                    )
                  </p>
                </div>

                <div className="text-sm space-y-1 text-slate-700">
                  <p>
                    Category:{" "}
                    <span className="font-semibold text-slate-900">
                      {inspectReg.category_name}
                    </span>
                  </p>
                  <p>
                    Singlet Size:{" "}
                    <span className="font-semibold text-slate-900">
                      {inspectReg.shirt_size_code}
                    </span>
                  </p>
                  <p>
                    Contact:{" "}
                    <span className="font-semibold text-slate-900">
                      {inspectReg.phone} · {inspectReg.email}
                    </span>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Assign Race Bib #
                  </label>
                  <input
                    type="text"
                    value={bibInput}
                    disabled={inspectReg.kit_claimed}
                    onChange={(e) => setBibInput(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold tabular-nums disabled:bg-paper-100 disabled:text-slate-500"
                  />
                </div>

                {inspectReg.kit_claimed ? (
                  <div className="rounded-xl bg-track-50 border border-track-200 p-3.5 text-xs text-track-900 font-medium">
                    Race kit already claimed on{" "}
                    <span className="font-bold">
                      {formatTimestamp(inspectReg.kit_claimed_at)}
                    </span>
                    . Approve and Reject actions are locked to prevent accidental
                    changes.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleApprove(inspectReg, bibInput)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Approve &amp; Assign Bib
                      </button>
                      {inspectReg.status === "approved" && (
                        <button
                          type="button"
                          onClick={() => handleToggleClaimed(inspectReg)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold"
                        >
                          Mark Kit Claimed
                        </button>
                      )}
                    </div>

                    <div className="pt-3 border-t border-paper-200 space-y-2">
                      <label className="block text-xs font-semibold text-slate-600">
                        Rejection Reason (preset chips)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_REJECTION_REASONS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRejectReason(preset)}
                            className="px-2.5 py-1 rounded-lg bg-paper-100 hover:bg-paper-200 text-xs text-slate-700"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Reason shown on runner's Race Pass"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleReject(inspectReg)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-sm font-bold"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject Registration
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <AdminTourWalkthrough
        open={tourOpen}
        onClose={() => setTourOpen(false)}
      />
    </div>
  );
}
