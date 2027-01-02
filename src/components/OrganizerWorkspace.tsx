"use client";

import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  HelpCircle,
  PackageCheck,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
  XCircle
} from "lucide-react";
import Link from "next/link";
import {
  AdminTourWalkthrough,
  hasCompletedAdminTour
} from "@/components/AdminTourWalkthrough";
import { ComplimentaryKitsCard } from "@/components/ComplimentaryKitsCard";
import { CrewScannerCard } from "@/components/CrewScannerCard";
import { EventQrCard } from "@/components/EventQrCard";
import { OrganizerVirtualTab } from "@/components/OrganizerVirtualTab";
import { PhotoLinksManager } from "@/components/PhotoLinksManager";
import { ReminderTemplatesCard } from "@/components/ReminderTemplatesCard";
import { ResultsManager } from "@/components/ResultsManager";
import { SignedPrivateImage } from "@/components/SignedPrivateImage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  approveRegistration,
  getEventAvailability,
  listEventRegistrations,
  markKitClaimed,
  rejectRegistration,
  submitDraftReview
} from "@/lib/data-service";
import {
  buildRegistrationsCsv,
  formatEventDate,
  formatEventDateRange,
  formatPhp,
  formatTimestamp,
  isBillableRegistration,
  suggestNextBibNumber
} from "@/lib/format";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type {
  EventAvailability,
  EventWithConfig,
  RegistrationRecord
} from "@/lib/types";
import { QrScanner } from "./QrScanner";

interface OrganizerWorkspaceProps {
  events: EventWithConfig[];
  initialEventId?: string;
  staffUserId?: string;
  onDataChanged?: () => void;
  allowAutoTour?: boolean;
  isSuperAdmin?: boolean;
}

const QUICK_REJECTION_REASONS = [
  "GCash reference number does not match statement",
  "Receipt screenshot is blurry or cropped",
  "Incorrect payment amount sent",
  "Duplicate GCash reference number"
];

export function OrganizerWorkspace({
  events,
  initialEventId,
  staffUserId,
  onDataChanged,
  allowAutoTour = true,
  isSuperAdmin = false
}: OrganizerWorkspaceProps) {
  const [tourOpen, setTourOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string>(
    initialEventId || events[0]?.id || ""
  );
  const [tab, setTab] = useState<
    "registrations" | "scanner" | "stock" | "virtual"
  >("registrations");

  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [availability, setAvailability] = useState<EventAvailability>({
    categories: [],
    shirt_sizes: []
  });
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [emailNotice, setEmailNotice] = useState<{
    kind: "success" | "warning";
    text: string;
  } | null>(null);
  const [copiedSlug, setCopiedSlug] = useState(false);
  const [virtualRefreshKey, setVirtualRefreshKey] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected" | "claimed"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [shirtFilter, setShirtFilter] = useState("all");

  const [inspectReg, setInspectReg] = useState<RegistrationRecord | null>(
    null
  );
  const [bibInput, setBibInput] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [processingId, setProcessingId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<RegistrationRecord | null>(
    null
  );
  const [deletingId, setDeletingId] = useState("");

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    setActionError("");
    try {
      const res = await fetch("/api/admin/registrations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationId: deleteTarget.id,
          eventId: deleteTarget.event_id
        })
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not delete registration.");
      }
      setRegistrations((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      if (inspectReg?.id === deleteTarget.id) {
        setInspectReg(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not delete registration."
      );
    } finally {
      setDeletingId("");
    }
  };

  const [scannedReg, setScannedReg] = useState<RegistrationRecord | null>(null);
  const [scanNotice, setScanNotice] = useState("");
  const [claimingId, setClaimingId] = useState("");

  const [draftReviewBusy, setDraftReviewBusy] = useState(false);
  const [showChangeForm, setShowChangeForm] = useState(false);
  const [changeNotes, setChangeNotes] = useState("");
  const [draftNotice, setDraftNotice] = useState("");
  const requestIdRef = useRef(0);

  const prevInitialEventIdRef = useRef<string | undefined>(initialEventId);

  useEffect(() => {
    if (
      initialEventId &&
      initialEventId !== prevInitialEventIdRef.current &&
      events.some((e) => e.id === initialEventId)
    ) {
      prevInitialEventIdRef.current = initialEventId;
      setSelectedEventId(initialEventId);
      return;
    }
    prevInitialEventIdRef.current = initialEventId;

    setSelectedEventId((prev) => {
      if (prev && events.some((e) => e.id === prev)) {
        return prev;
      }
      if (initialEventId && events.some((e) => e.id === initialEventId)) {
        return initialEventId;
      }
      return events[0]?.id ?? "";
    });
  }, [initialEventId, events]);

  const activeEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? events[0] ?? null,
    [events, selectedEventId]
  );
  const activeEventId = activeEvent?.id ?? "";

  const loadEventData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if (!activeEventId) {
      setRegistrations([]);
      setAvailability({ categories: [], shirt_sizes: [] });
      setLoading(false);
      return;
    }
    setLoading(true);
    setActionError("");
    setRegistrations([]);
    setAvailability({ categories: [], shirt_sizes: [] });
    setInspectReg(null);
    try {
      const [regs, avail] = await Promise.all([
        listEventRegistrations(activeEventId),
        getEventAvailability(activeEventId)
      ]);
      if (requestId !== requestIdRef.current) return;
      setRegistrations(regs);
      setAvailability(avail);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setActionError(
        err instanceof Error ? err.message : "Failed loading registrations."
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [activeEventId]);

  useEffect(() => {
    loadEventData();
    setScannedReg(null);
    setScanNotice("");
  }, [loadEventData]);

  useEffect(() => {
    if (!allowAutoTour || !activeEventId) return;
    if (!hasCompletedAdminTour()) {
      const id = window.setTimeout(() => setTourOpen(true), 450);
      return () => window.clearTimeout(id);
    }
  }, [allowAutoTour, activeEventId]);

  const gcashRefCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of registrations) {
      if (r.status === "rejected") continue;
      const key = r.gcash_ref_no.trim().toUpperCase();
      if (
        !key ||
        key === "FREE-DIGITAL" ||
        key === "FREE" ||
        key === "COMPLIMENTARY" ||
        key === "COMP"
      ) {
        continue;
      }
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [registrations]);

  const stats = useMemo(() => {
    const pending = registrations.filter((r) => r.status === "pending").length;
    const approvedRegs = registrations.filter((r) => r.status === "approved");
    const approved = approvedRegs.length;
    const billableApproved =
      activeEvent?.event_type === "virtual"
        ? approvedRegs.filter(isBillableRegistration).length
        : approved;
    const freeExemptCount = approved - billableApproved;
    const claimed = registrations.filter((r) => r.kit_claimed).length;
    const adminFee = activeEvent?.admin_fee_php ?? 20;
    const feeDue = billableApproved * adminFee;
    return {
      pending,
      approved,
      billableApproved,
      freeExemptCount,
      claimed,
      adminFee,
      feeDue
    };
  }, [registrations, activeEvent]);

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
      return (
        r.full_name.toLowerCase().includes(q) ||
        r.registration_code.toLowerCase().includes(q) ||
        r.gcash_ref_no.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.bib_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    registrations,
    searchQuery,
    statusFilter,
    categoryFilter,
    shirtFilter
  ]);

  const openInspector = (reg: RegistrationRecord) => {
    setInspectReg(reg);
    const cat = activeEvent?.categories.find((c) => c.id === reg.category_id);
    setBibInput(
      reg.bib_number || suggestNextBibNumber(cat, registrations)
    );
    setRejectReason(reg.rejection_reason || "");
    setActionError("");
  };

  const sendStaffEmailNotification = useCallback(
    async (
      type: "approved" | "rejected",
      registrationCode: string,
      runnerEmail: string
    ) => {
      try {
        const supabase = createBrowserSupabaseClient();
        const postEmail = async (forceRefresh: boolean) => {
          const headers: Record<string, string> = {
            "Content-Type": "application/json"
          };
          if (supabase) {
            if (forceRefresh) {
              const { data } = await supabase.auth.refreshSession();
              if (data.session?.access_token) {
                headers.Authorization = `Bearer ${data.session.access_token}`;
              }
            } else {
              const {
                data: { session }
              } = await supabase.auth.getSession();
              if (session?.access_token) {
                headers.Authorization = `Bearer ${session.access_token}`;
              }
            }
          }
          return fetch("/api/email", {
            method: "POST",
            headers,
            body: JSON.stringify({
              type,
              registrationCode,
              eventSlug: activeEvent?.slug
            })
          });
        };

        let res = await postEmail(false);
        if (res.status === 401 && supabase) {
          res = await postEmail(true);
        }

        const json = (await res.json().catch(() => ({}))) as {
          sent?: boolean;
          skipped?: boolean;
          reason?: string;
          error?: string;
        };

        if (!res.ok) {
          setEmailNotice({
            kind: "warning",
            text: `Saved status, but email failed: ${json.error || `HTTP ${res.status}`}`
          });
        } else if (json.sent) {
          setEmailNotice({
            kind: "success",
            text: `${
              type === "approved" ? "Approval" : "Rejection"
            } email sent to ${runnerEmail}.`
          });
        } else {
          setEmailNotice({
            kind: "warning",
            text: `Saved status, but email was not sent: ${
              json.reason || "Email service skipped sending."
            }`
          });
        }
      } catch {
        setEmailNotice({
          kind: "warning",
          text: "Saved status, but could not reach the email service."
        });
      }
    },
    [activeEvent?.slug]
  );

  const handleApprove = async (reg: RegistrationRecord, customBib?: string) => {
    setActionError("");
    setEmailNotice(null);
    setProcessingId(reg.id);
    try {
      const cat = activeEvent?.categories.find((c) => c.id === reg.category_id);
      const nextBib =
        (customBib ?? reg.bib_number) ||
        suggestNextBibNumber(cat, registrations);
      const updated = await approveRegistration(reg.id, nextBib, staffUserId);
      setRegistrations((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      if (inspectReg?.id === updated.id) {
        setInspectReg(updated);
      }
      await sendStaffEmailNotification(
        "approved",
        updated.registration_code,
        updated.email
      );
      onDataChanged?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not approve registration."
      );
    } finally {
      setProcessingId("");
    }
  };

  const handleReject = async (reg: RegistrationRecord) => {
    setActionError("");
    setEmailNotice(null);
    setProcessingId(reg.id);
    try {
      const updated = await rejectRegistration(
        reg.id,
        rejectReason.trim() || "GCash payment could not be verified."
      );
      setRegistrations((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      if (inspectReg?.id === updated.id) {
        setInspectReg(updated);
      }
      if (activeEvent) {
        const avail = await getEventAvailability(activeEvent.id);
        setAvailability(avail);
      }
      await sendStaffEmailNotification(
        "rejected",
        updated.registration_code,
        updated.email
      );
      onDataChanged?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not reject registration."
      );
    } finally {
      setProcessingId("");
    }
  };

  const handleClaimKit = async (reg: RegistrationRecord) => {
    setActionError("");
    setClaimingId(reg.id);
    try {
      const updated = await markKitClaimed(reg.id, staffUserId);
      setRegistrations((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      if (inspectReg?.id === updated.id) {
        setInspectReg(updated);
      }
      if (scannedReg?.id === updated.id) {
        setScannedReg(updated);
        setScanNotice(
          `Kit marked as Claimed ✓ for ${updated.full_name} (${updated.shirt_size_code}).`
        );
      }
      onDataChanged?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not mark kit claimed."
      );
    } finally {
      setClaimingId("");
    }
  };

  const verificationPanelRef = useRef<HTMLDivElement | null>(null);

  const handleQrDetected = useCallback(
    (code: string) => {
      setActionError("");
      setScanNotice("");
      const normalized = code.trim().toUpperCase();
      const match = registrations.find(
        (r) =>
          r.registration_code.toUpperCase() === normalized ||
          (r.bib_number && r.bib_number.toUpperCase() === normalized)
      );
      if (!match) {
        setScannedReg(null);
        setScanNotice(
          `Code "${normalized}" was not found under ${activeEvent?.title || "this event"}.`
        );
      } else {
        setScannedReg(match);
      }
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        requestAnimationFrame(() => {
          verificationPanelRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
          });
        });
      }
    },
    [registrations, activeEvent]
  );

  const handleExportCsv = () => {
    if (!activeEvent) return;
    const csv = buildRegistrationsCsv(activeEvent, registrations);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeEvent.slug}-registrations-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyRegistrationLink = async () => {
    if (!activeEvent) return;
    const url = `${window.location.origin}/r/${activeEvent.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(true);
      setTimeout(() => setCopiedSlug(false), 2000);
    } catch {
      // Ignore
    }
  };

  if (!activeEvent) {
    return (
      <div className="rounded-2xl bg-white border border-paper-200 p-8 text-center text-sm text-slate-600">
        No race events are assigned to your organizer account yet. Ask GEN-X RUNNING to link your event.
      </div>
    );
  }

  const handleApproveDraft = async () => {
    setDraftReviewBusy(true);
    setActionError("");
    setDraftNotice("");
    try {
      await submitDraftReview(activeEvent.id, "approve");
      setDraftNotice("Event approved and published live!");
      await loadEventData();
      onDataChanged?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not publish draft event."
      );
    } finally {
      setDraftReviewBusy(false);
    }
  };

  const handleRequestChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeNotes.trim()) return;
    setDraftReviewBusy(true);
    setActionError("");
    setDraftNotice("");
    try {
      await submitDraftReview(
        activeEvent.id,
        "request_changes",
        changeNotes.trim()
      );
      setShowChangeForm(false);
      setChangeNotes("");
      setDraftNotice(
        "Change request sent to GEN-X RUNNING. We'll update the draft and notify you."
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not send change request."
      );
    } finally {
      setDraftReviewBusy(false);
    }
  };

  const totalSlotCap = activeEvent.categories.reduce(
    (sum, c) => sum + (Number(c.slot_cap) || 0),
    0
  );
  const totalShirtStock = activeEvent.shirt_sizes.reduce(
    (sum, s) => sum + (Number(s.stock_cap) || 0),
    0
  );
  const shirtShortfall = totalSlotCap - totalShirtStock;

  return (
    <div className="space-y-6">
      {/* Slim mobile-only sticky bar showing ONLY the event name / switcher */}
      <div className="sticky top-16 z-20 md:hidden -mx-4 px-4 py-2 bg-white/95 backdrop-blur-sm border-b border-paper-200 shadow-sm">
        {events.length > 1 ? (
          <select
            value={activeEvent.id}
            onChange={(e) => setSelectedEventId(e.target.value)}
            aria-label="Select race event"
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-bold text-slate-900 bg-white truncate"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        ) : (
          <p className="font-display font-bold text-lg text-slate-900 truncate">
            {activeEvent.title}
          </p>
        )}
      </div>

      <div
        data-tour="event-kpis"
        className="relative md:sticky md:top-16 z-20 rounded-xl sm:rounded-2xl bg-white/95 backdrop-blur-sm border border-paper-200 p-3 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4"
      >
        <div className="space-y-0.5 sm:space-y-1 min-w-0">
          {events.length > 1 ? (
            <select
              value={activeEvent.id}
              onChange={(e) => setSelectedEventId(e.target.value)}
              aria-label="Select race event"
              className="hidden md:block w-full sm:w-auto max-w-full px-3.5 py-2 rounded-xl border border-slate-300 text-base font-bold text-slate-900 bg-white"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          ) : (
            <h2 className="hidden md:block font-display font-bold text-3xl text-slate-900 truncate">
              {activeEvent.title}
            </h2>
          )}
          <p className="text-xs sm:text-sm text-slate-600 truncate">
            {formatEventDateRange(activeEvent)} · {activeEvent.venue},{" "}
            {activeEvent.city}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTourOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl border border-paper-200 bg-white hover:bg-paper-100 text-slate-700 text-xs font-bold transition-colors duration-150"
          >
            <HelpCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-track-700" />
            <span className="sm:hidden">Guide</span>
            <span className="hidden sm:inline">Quick Guide</span>
          </button>
          <button
            type="button"
            onClick={copyRegistrationLink}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs sm:text-sm font-semibold transition-colors duration-150"
          >
            {copiedSlug ? (
              <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
            <span className="sm:hidden">
              {copiedSlug ? "Copied" : "Copy Link"}
            </span>
            <span className="hidden sm:inline">
              {copiedSlug ? "Link copied" : `Copy /r/${activeEvent.slug}`}
            </span>
          </button>

          <Link
            href={`/r/${activeEvent.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs sm:text-sm font-semibold transition-colors duration-150"
          >
            <span className="sm:hidden">View</span>
            <span className="hidden sm:inline">View race page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {draftNotice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-950 font-medium flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{draftNotice}</span>
        </div>
      )}

      {activeEvent.event_type === "virtual" && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-5 py-3 text-sm text-indigo-950 flex items-center gap-2.5">
          <span className="px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-xs font-extrabold uppercase tracking-wide shrink-0">
            Virtual Run
          </span>
          <span>This event is set up as a Virtual Run.</span>
        </div>
      )}

      {activeEvent.categories.length > 0 &&
        activeEvent.shirt_sizes.length > 0 &&
        shirtShortfall > 0 && (
          <div
            role="alert"
            className="rounded-2xl bg-amber-50 border border-amber-300 px-5 py-3.5 text-sm text-amber-950 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Oversell Warning:{" "}
                {activeEvent.singlet_enabled === false &&
                activeEvent.finisher_shirt_enabled !== false
                  ? "Finisher shirt"
                  : "Singlet"}{" "}
                stock is {shirtShortfall}{" "}
                {shirtShortfall === 1 ? "unit" : "units"} short of category slot
                caps
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                Total{" "}
                {activeEvent.singlet_enabled === false &&
                activeEvent.finisher_shirt_enabled !== false
                  ? "finisher shirt"
                  : "singlet"}{" "}
                stock is <strong>{totalShirtStock}</strong> vs.{" "}
                <strong>{totalSlotCap}</strong> total race slots.{" "}
                {isSuperAdmin ? (
                  <>
                    Update shirt size caps or category slot caps in Edit Event
                    to avoid running out of sizes before slots sell out.
                  </>
                ) : (
                  <>
                    Contact GenX-Racereg Support (
                    <a
                      href="mailto:hello@genxrunning.com"
                      className="underline font-semibold hover:text-amber-950"
                    >
                      hello@genxrunning.com
                    </a>{" "}
                    or{" "}
                    <a
                      href="https://www.facebook.com/GenXRunning/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-semibold hover:text-amber-950"
                    >
                      Facebook
                    </a>
                    ) to adjust shirt size caps or category slot caps before
                    sizes sell out.
                  </>
                )}
              </p>
            </div>
          </div>
        )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-medium text-slate-500">Pending Review</p>
          {loading ? (
            <div className="h-9 w-16 mt-1 rounded-lg bg-paper-200 animate-pulse" />
          ) : (
            <p className="font-display font-extrabold text-3xl text-amber-600 tabular-nums mt-1">
              {stats.pending}
            </p>
          )}
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-medium text-slate-500">Approved Runners</p>
          {loading ? (
            <div className="h-9 w-16 mt-1 rounded-lg bg-paper-200 animate-pulse" />
          ) : (
            <p className="font-display font-extrabold text-3xl text-emerald-700 tabular-nums mt-1">
              {stats.approved}
            </p>
          )}
        </div>
        {activeEvent.event_type !== "virtual" && (
          <div className="rounded-2xl bg-white border border-paper-200 p-4">
            <p className="text-xs font-medium text-slate-500">Kits Claimed</p>
            {loading ? (
              <div className="h-9 w-24 mt-1 rounded-lg bg-paper-200 animate-pulse" />
            ) : (
              <p className="font-display font-extrabold text-3xl text-track-700 tabular-nums mt-1">
                {stats.claimed} / {stats.approved}
              </p>
            )}
          </div>
        )}
        <div className="rounded-2xl bg-abyss text-white p-4">
          <p className="text-xs text-slate-300">
            Web Admin Fee Due (
            {loading
              ? "…"
              : stats.freeExemptCount > 0
                ? `${stats.billableApproved} billable × ${formatPhp(stats.adminFee)}`
                : `${stats.approved} × ${formatPhp(stats.adminFee)}`}
            )
          </p>
          {loading ? (
            <div className="h-9 w-24 mt-1 rounded-lg bg-petroleum-700 animate-pulse" />
          ) : (
            <p className="font-display font-extrabold text-3xl text-track-300 tabular-nums mt-1">
              {formatPhp(stats.feeDue)}
            </p>
          )}
          {!loading && stats.freeExemptCount > 0 && (
            <p className="text-[11px] text-emerald-300 mt-1">
              {stats.freeExemptCount} Free Digital (exempt · ₱0)
            </p>
          )}
          <span
            className={`inline-block mt-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
              activeEvent.organizer_absorbs_admin_fee
                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                : "bg-white/10 text-slate-200 border border-white/15"
            }`}
          >
            {activeEvent.organizer_absorbs_admin_fee
              ? "All-in (Organizer Absorbs)"
              : "Pass-through (Runner Pays)"}
          </span>
        </div>
      </div>

      {activeEvent.event_type !== "virtual" && (
        <>
          <div data-tour="crew-pin">
            <CrewScannerCard event={activeEvent} registrations={registrations} />
          </div>

          <div data-tour="slots-stock">
            <ComplimentaryKitsCard event={activeEvent} />
          </div>
        </>
      )}

      <div data-tour="promote-tools" className="space-y-6">
        <EventQrCard
          slug={activeEvent.slug}
          title={activeEvent.title}
          eventDate={activeEvent.event_date}
          city={activeEvent.city}
          organizerName={activeEvent.organizer_name}
          isVirtual={activeEvent.event_type === "virtual"}
        />
      </div>

      {activeEvent.status === "draft" && (
        <div className="rounded-2xl bg-sky-50 border-2 border-sky-300 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-sky-700">
                Draft Review Safeguard · Not Yet Public
              </p>
              <h3 className="font-display font-bold text-xl text-slate-900">
                Verify Prices, Categories &amp; GCash Details Before Going Live
              </h3>
              <p className="text-sm text-slate-700">
                Preview the unpublished registration page first. If everything looks accurate, click <strong>Confirm &amp; Publish Live</strong> — or click <strong>Request Changes</strong> if anything needs fixing.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href={`/r/${activeEvent.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-sky-300 hover:bg-sky-100 text-sky-900 text-xs font-bold transition-colors duration-150"
              >
                <Eye className="w-4 h-4" />
                Preview Draft Page
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                disabled={draftReviewBusy}
                onClick={handleApproveDraft}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors duration-150 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {draftReviewBusy ? "Publishing..." : "Confirm & Publish Live"}
              </button>
              <button
                type="button"
                disabled={draftReviewBusy}
                onClick={() => setShowChangeForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold transition-colors duration-150"
              >
                Request Changes
              </button>
            </div>
          </div>

          {showChangeForm && (
            <form
              onSubmit={handleRequestChanges}
              className="rounded-xl bg-white border border-sky-200 p-4 space-y-3"
            >
              <label className="block text-xs font-bold text-slate-700">
                What needs to be corrected before publishing?
              </label>
              <textarea
                rows={3}
                required
                value={changeNotes}
                onChange={(e) => setChangeNotes(e.target.value)}
                placeholder="e.g. Change 10K Early Bird price from ₱850 to ₱750, and update gun start to 5:00 AM."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowChangeForm(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={draftReviewBusy || !changeNotes.trim()}
                  className="px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  {draftReviewBusy ? "Sending..." : "Send Change Request"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div
        data-tour="verify-receipts"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div
          role="tablist"
          aria-label="Organizer tools"
          className="inline-flex p-1 rounded-xl bg-white border border-paper-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "registrations"}
            onClick={() => setTab("registrations")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              tab === "registrations"
                ? "bg-abyss text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-4 h-4" />
            Registrations
          </button>
          {activeEvent.event_type !== "virtual" && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "scanner"}
              onClick={() => setTab("scanner")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
                tab === "scanner"
                  ? "bg-abyss text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <QrCode className="w-4 h-4" />
              QR Kit Scanner
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === "stock"}
            onClick={() => setTab("stock")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              tab === "stock"
                ? "bg-abyss text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PackageCheck className="w-4 h-4" />
            {activeEvent.event_type === "virtual" &&
            activeEvent.singlet_enabled === false &&
            activeEvent.finisher_shirt_enabled === false
              ? "Category Slots"
              : "Slots & Shirt Stock"}
          </button>
          {activeEvent.event_type === "virtual" && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "virtual"}
              onClick={() => setTab("virtual")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
                tab === "virtual"
                  ? "bg-indigo-700 text-white"
                  : "text-indigo-700 hover:text-indigo-900"
              }`}
            >
              Virtual Run
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              loadEventData();
              setVirtualRefreshKey((k) => k + 1);
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-paper-200 hover:border-slate-300 text-slate-800 text-sm font-semibold transition-colors duration-150 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors duration-150"
          >
            <Download className="w-4 h-4" />
            1-Click CSV Export
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
          {actionError}
        </div>
      )}

      {emailNotice && (
        <div
          className={`rounded-xl border p-3.5 text-sm font-medium ${
            emailNotice.kind === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          {emailNotice.text}
        </div>
      )}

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
              <option value="all">All statuses ({registrations.length})</option>
              <option value="pending">Pending ({stats.pending})</option>
              <option value="approved">Approved ({stats.approved})</option>
              {activeEvent.event_type !== "virtual" && (
                <option value="claimed">Kit Claimed ({stats.claimed})</option>
              )}
              <option value="rejected">Rejected</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by distance"
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="all">All distances</option>
              {activeEvent.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            {activeEvent.event_type !== "virtual" && (
              <select
                value={shirtFilter}
                onChange={(e) => setShirtFilter(e.target.value)}
                aria-label="Filter by shirt size"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="all">All singlet sizes</option>
                {activeEvent.shirt_sizes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.size_code}
                  </option>
                ))}
              </select>
            )}
          </div>

          {loading ? (
            <div className="rounded-2xl bg-white border border-paper-200 p-8 text-center text-sm text-slate-600">
              Loading registrations...
            </div>
          ) : filteredRegistrations.length === 0 ? (
            <div className="rounded-2xl bg-white border border-paper-200 p-8 text-center text-sm text-slate-600">
              No registrations match your current filters.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-paper-50 border-b border-paper-200 text-xs text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Runner</th>
                      <th className="py-3 px-4 font-semibold">
                        {activeEvent.event_type === "virtual"
                          ? "Distance & Entry Type"
                          : "Distance & Size"}
                      </th>
                      <th className="py-3 px-4 font-semibold">
                        {activeEvent.event_type === "virtual"
                          ? "Entry / GCash Ref #"
                          : "GCash Ref # & Total"}
                      </th>
                      <th className="py-3 px-4 font-semibold">
                        {activeEvent.event_type === "virtual"
                          ? "E-Bib / Status"
                          : "Bib / Status"}
                      </th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-200">
                    {filteredRegistrations.map((reg) => {
                      const refKey = reg.gcash_ref_no.trim().toUpperCase();
                      const isFreeRef =
                        !refKey ||
                        refKey === "FREE-DIGITAL" ||
                        refKey === "FREE" ||
                        refKey === "COMPLIMENTARY" ||
                        refKey === "COMP";
                      const isDupRef =
                        reg.status !== "rejected" &&
                        !isFreeRef &&
                        (gcashRefCounts.get(refKey) ?? 0) > 1;
                      const isVirtualEvent = activeEvent.event_type === "virtual";
                      const isFreeDigitalRow =
                        isVirtualEvent &&
                        (refKey === "FREE-DIGITAL" ||
                          (reg.reward_tier === "digital_free" &&
                            Number(reg.total_fee_php ?? 0) === 0));
                      const virtualTierLabel =
                        reg.reward_tier === "medal_shirt"
                          ? "Medal + Finisher Shirt"
                          : reg.reward_tier === "medal_only"
                          ? "Medal Only"
                          : isFreeDigitalRow
                          ? "Free Digital (₱0)"
                          : "Digital E-Bib";
                      return (
                        <tr key={reg.id} className="hover:bg-paper-50/70">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">
                              {reg.full_name}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {reg.registration_code} · {reg.phone}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">
                              {reg.category_name}
                            </p>
                            {isVirtualEvent ? (
                              <p className="text-xs text-slate-600">
                                {virtualTierLabel}
                                {reg.finisher_shirt_size &&
                                reg.finisher_shirt_size !== "N/A"
                                  ? ` · Shirt: ${reg.finisher_shirt_size}`
                                  : ""}
                              </p>
                            ) : (
                              <>
                                <p className="text-xs text-slate-600">
                                  {activeEvent.singlet_enabled === false &&
                                  activeEvent.finisher_shirt_enabled !== false
                                    ? "Finisher Shirt"
                                    : "Singlet"}
                                  : <span className="font-bold">{reg.shirt_size_code}</span>
                                </p>
                                {activeEvent.singlet_enabled !== false &&
                                  activeEvent.finisher_shirt_enabled !== false &&
                                  reg.finisher_shirt_size && (
                                    <p className="text-xs text-slate-600">
                                      Finisher:{" "}
                                      <span
                                        className={`font-bold ${
                                          reg.finisher_shirt_size !== reg.shirt_size_code
                                            ? "text-amber-700"
                                            : ""
                                        }`}
                                      >
                                        {reg.finisher_shirt_size}
                                      </span>
                                    </p>
                                  )}
                              </>
                            )}
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            {isFreeDigitalRow ? (
                              <>
                                <p className="font-bold text-indigo-800">
                                  Free Digital
                                </p>
                                <p className="text-xs text-slate-600">₱0</p>
                              </>
                            ) : (
                              <>
                                <p className="font-bold text-slate-900">
                                  {reg.gcash_ref_no}
                                </p>
                                <p className="text-xs text-slate-600">
                                  {formatPhp(reg.total_fee_php)}
                                </p>
                              </>
                            )}
                            {isDupRef && (
                              <p className="text-xs font-bold text-rose-700 flex items-center gap-1 mt-0.5">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Duplicate GCash Ref #
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-xs font-bold text-slate-900 tabular-nums">
                              {reg.bib_number || "No bib yet"}
                            </p>
                            <p
                              className={`text-xs font-semibold mt-0.5 ${
                                reg.kit_claimed
                                  ? "text-track-700"
                                  : reg.status === "approved"
                                  ? "text-emerald-700"
                                  : reg.status === "rejected"
                                  ? "text-rose-700"
                                  : "text-amber-700"
                              }`}
                            >
                              {reg.kit_claimed
                                ? "Kit Claimed ✓"
                                : reg.status === "approved"
                                ? "Approved"
                                : reg.status === "rejected"
                                ? "Rejected"
                                : "Pending Review"}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openInspector(reg)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                            {reg.status === "pending" && (
                              <button
                                type="button"
                                disabled={processingId === reg.id}
                                onClick={() => handleApprove(reg)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(reg)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold transition-colors duration-150"
                              title="Permanently delete registration"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-paper-200">
                {filteredRegistrations.map((reg) => {
                  const refKey = reg.gcash_ref_no.trim().toUpperCase();
                  const isFreeRef =
                    !refKey ||
                    refKey === "FREE-DIGITAL" ||
                    refKey === "FREE" ||
                    refKey === "COMPLIMENTARY" ||
                    refKey === "COMP";
                  const isDupRef =
                    reg.status !== "rejected" &&
                    !isFreeRef &&
                    (gcashRefCounts.get(refKey) ?? 0) > 1;
                  const isVirtualEvent = activeEvent.event_type === "virtual";
                  const isFreeDigitalRow =
                    isVirtualEvent &&
                    (refKey === "FREE-DIGITAL" ||
                      (reg.reward_tier === "digital_free" &&
                        Number(reg.total_fee_php ?? 0) === 0));
                  const virtualTierLabel =
                    reg.reward_tier === "medal_shirt"
                      ? "Medal + Finisher Shirt"
                      : reg.reward_tier === "medal_only"
                      ? "Medal Only"
                      : isFreeDigitalRow
                      ? "Free Digital (₱0)"
                      : "Digital E-Bib";
                  return (
                    <div key={reg.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">
                            {reg.full_name}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {reg.registration_code} · {reg.category_name} ·{" "}
                            {isVirtualEvent ? (
                              <>
                                <span className="font-semibold text-slate-700">
                                  {virtualTierLabel}
                                </span>
                                {reg.finisher_shirt_size &&
                                reg.finisher_shirt_size !== "N/A"
                                  ? ` · Shirt ${reg.finisher_shirt_size}`
                                  : ""}
                              </>
                            ) : (
                              <>
                                {activeEvent.singlet_enabled === false &&
                                activeEvent.finisher_shirt_enabled !== false
                                  ? "Finisher Shirt"
                                  : "Singlet"}{" "}
                                <span className="font-bold text-slate-800">
                                  {reg.shirt_size_code}
                                </span>
                                {activeEvent.singlet_enabled !== false &&
                                  activeEvent.finisher_shirt_enabled !== false &&
                                  reg.finisher_shirt_size && (
                                    <>
                                      {" "}
                                      · Finisher{" "}
                                      <span
                                        className={`font-bold ${
                                          reg.finisher_shirt_size !== reg.shirt_size_code
                                            ? "text-amber-700"
                                            : "text-slate-800"
                                        }`}
                                      >
                                        {reg.finisher_shirt_size}
                                      </span>
                                    </>
                                  )}
                              </>
                            )}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            reg.kit_claimed
                              ? "text-track-700"
                              : reg.status === "approved"
                              ? "text-emerald-700"
                              : reg.status === "rejected"
                              ? "text-rose-700"
                              : "text-amber-700"
                          }`}
                        >
                          {reg.kit_claimed
                            ? "Kit Claimed ✓"
                            : reg.status === "approved"
                            ? "Approved"
                            : reg.status === "rejected"
                            ? "Rejected"
                            : "Pending"}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap justify-between gap-2 tabular-nums">
                        <span>
                          {isFreeDigitalRow
                            ? "Entry: Free Digital"
                            : `Ref: ${reg.gcash_ref_no}`}
                        </span>
                        <span className="font-bold text-slate-900">
                          {isFreeDigitalRow ? "₱0" : formatPhp(reg.total_fee_php)}
                        </span>
                      </div>

                      {isDupRef && (
                        <p className="text-xs font-bold text-rose-700 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Duplicate GCash Ref # detected
                        </p>
                      )}

                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openInspector(reg)}
                          className="flex-1 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-900 text-xs font-semibold"
                        >
                          {isFreeDigitalRow ? "Inspect Details" : "Inspect Receipt"}
                        </button>
                        {reg.status === "pending" && (
                          <button
                            type="button"
                            disabled={processingId === reg.id}
                            onClick={() => handleApprove(reg)}
                            className="flex-1 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                          >
                            1-Click Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(reg)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold shrink-0"
                          title="Permanently delete registration"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "scanner" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
            <div>
              <h3 className="font-display font-bold text-2xl text-slate-900">
                Race-Kit Claiming QR Scanner
              </h3>
              <p className="text-sm text-slate-600">
                Scan the runner&apos;s QR Race Pass or enter their GENX code to verify payment and singlet size.
              </p>
            </div>
            <QrScanner onCodeDetected={handleQrDetected} />
          </div>

          <div
            ref={verificationPanelRef}
            className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4"
          >
            <h3 className="font-display font-bold text-2xl text-slate-900">
              Runner Kit Verification
            </h3>

            {scanNotice && (
              <div
                className={`rounded-xl p-4 text-sm font-medium ${
                  scanNotice.includes("Claimed ✓")
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border border-amber-200 text-amber-900"
                }`}
              >
                {scanNotice}
              </div>
            )}

            {!scannedReg ? (
              <div className="rounded-xl bg-paper-50 border border-paper-200 p-8 text-center text-sm text-slate-500">
                Scan a runner&apos;s QR Race Pass or enter a registration code (e.g.{" "}
                <span className="font-mono font-semibold text-slate-700">GENX-XXXXXX</span>) above.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-xl bg-abyss text-white p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-300">Runner Name</p>
                    <p className="font-display font-bold text-3xl text-white">
                      {scannedReg.full_name}
                    </p>
                    <p className="text-sm text-track-300 mt-0.5 tabular-nums">
                      {scannedReg.registration_code} · Bib{" "}
                      {scannedReg.bib_number || "Unassigned"}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-300">Singlet Size</p>
                    <p className="font-display font-extrabold text-5xl text-track-400 leading-none">
                      {scannedReg.shirt_size_code}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3 rounded-xl bg-paper-50 border border-paper-200">
                    <p className="text-xs text-slate-500">Distance Category</p>
                    <p className="font-bold text-slate-900">
                      {scannedReg.category_name}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-paper-50 border border-paper-200">
                    <p className="text-xs text-slate-500">Payment Status</p>
                    <p className="font-bold text-slate-900 capitalize">
                      {scannedReg.status}
                    </p>
                  </div>
                </div>

                {scannedReg.kit_claimed ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-950 flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="font-bold">Already Claimed ✓</p>
                      <p className="text-xs">
                        Released on {formatTimestamp(scannedReg.kit_claimed_at)}.
                      </p>
                    </div>
                  </div>
                ) : scannedReg.status === "approved" ? (
                  <button
                    type="button"
                    disabled={claimingId === scannedReg.id}
                    onClick={() => handleClaimKit(scannedReg)}
                    className="w-full py-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base transition-colors duration-150 disabled:opacity-50"
                  >
                    {claimingId === scannedReg.id
                      ? "Marking claimed..."
                      : `Confirm Kit Claimed ✓ (${scannedReg.shirt_size_code} Singlet)`}
                  </button>
                ) : (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2.5 text-sm text-amber-950">
                    <p className="font-bold">
                      Cannot claim kit yet (status: {scannedReg.status})
                    </p>
                    <p>
                      Verify the runner&apos;s GCash payment before handing over their race kit.
                    </p>
                    <button
                      type="button"
                      onClick={() => openInspector(scannedReg)}
                      className="px-4 py-2 rounded-lg bg-abyss text-white text-xs font-semibold"
                    >
                      Inspect Receipt Now
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "virtual" && activeEvent.event_type === "virtual" && (
        <OrganizerVirtualTab
          event={activeEvent}
          registrations={registrations}
          onRefreshRegistrations={() => loadEventData()}
          refreshSignal={virtualRefreshKey}
        />
      )}

      {tab === "stock" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
            <h3 className="font-display font-bold text-2xl text-slate-900">
              Category Slot Caps
            </h3>
            <div className="space-y-3">
              {activeEvent.categories.map((cat) => {
                const avail = availability.categories.find(
                  (c) => c.id === cat.id
                );
                const used = avail?.used_slots ?? 0;
                const remaining =
                  avail?.remaining_slots ?? Math.max(0, cat.slot_cap - used);
                const pct = Math.min(100, Math.round((used / cat.slot_cap) * 100));

                return (
                  <div key={cat.id} className="space-y-1.5">
                    <div className="flex justify-between text-sm tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {cat.name}
                      </span>
                      <span
                        className={
                          remaining <= 0
                            ? "font-bold text-rose-700"
                            : "text-slate-600"
                        }
                      >
                        {used} / {cat.slot_cap} used ({remaining} left)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-paper-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          remaining <= 0 ? "bg-rose-600" : "bg-track-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
            <h3 className="font-display font-bold text-2xl text-slate-900">
              {activeEvent.singlet_enabled === false &&
              activeEvent.finisher_shirt_enabled !== false
                ? "Finisher Shirt Stock Limits"
                : "Singlet / Shirt Stock Limits"}
            </h3>
            <div className="space-y-3">
              {activeEvent.shirt_sizes.map((shirt) => {
                const avail = availability.shirt_sizes.find(
                  (s) => s.id === shirt.id
                );
                const used = avail?.used_stock ?? 0;
                const remaining =
                  avail?.remaining_stock ?? Math.max(0, shirt.stock_cap - used);
                const pct =
                  shirt.stock_cap > 0
                    ? Math.min(100, Math.round((used / shirt.stock_cap) * 100))
                    : 100;

                return (
                  <div key={shirt.id} className="space-y-1.5">
                    <div className="flex justify-between text-sm tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {shirt.size_code} · {shirt.size_label}
                      </span>
                      <span
                        className={
                          remaining <= 0
                            ? "font-bold text-rose-700"
                            : "text-slate-600"
                        }
                      >
                        {used} / {shirt.stock_cap} ({remaining} left)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-paper-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          remaining <= 0 ? "bg-rose-600" : "bg-abyss"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {activeEvent.singlet_enabled !== false &&
            activeEvent.finisher_shirt_enabled !== false && (
              <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-2xl text-slate-900">
                    Finisher Shirt Stock Limits
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-paper-100 border border-paper-200 text-slate-700">
                    {Object.values(activeEvent.finisher_shirt_stock ?? {}).some(
                      (v) => v > 0
                    )
                      ? "Separate Caps · Auto-locks when full"
                      : "Shared Caps · Auto-locks when full"}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
                  {activeEvent.shirt_sizes.map((shirt) => {
                    const explicitCap =
                      activeEvent.finisher_shirt_stock?.[shirt.size_code] ?? 0;
                    const cap = explicitCap > 0 ? explicitCap : shirt.stock_cap;
                    const used = registrations.filter(
                      (r) =>
                        (r.status === "pending" || r.status === "approved") &&
                        r.finisher_shirt_size === shirt.size_code
                    ).length;
                    const remaining = Math.max(0, cap - used);
                    const pct =
                      cap > 0
                        ? Math.min(100, Math.round((used / cap) * 100))
                        : 100;

                    return (
                      <div key={shirt.id} className="space-y-1.5">
                        <div className="flex justify-between text-sm tabular-nums">
                          <span className="font-semibold text-slate-900">
                            {shirt.size_code} · {shirt.size_label}
                          </span>
                          <span
                            className={
                              remaining <= 0
                                ? "font-bold text-rose-700"
                                : "text-slate-600"
                            }
                          >
                            {used} / {cap} (
                            {remaining <= 0 ? "Sold out" : `${remaining} left`})
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-paper-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              remaining <= 0 ? "bg-rose-600" : "bg-track-600"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
        </div>
      )}

      <div className="space-y-6 pt-2">
        <ReminderTemplatesCard event={activeEvent} registrations={registrations} />
        <ResultsManager event={activeEvent} />
        <PhotoLinksManager key={activeEvent.id} event={activeEvent} />
      </div>

      {inspectReg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspect GCash payment receipt"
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

            {(() => {
              const isVirtualInspect = activeEvent.event_type === "virtual";
              const inspectRefKey = inspectReg.gcash_ref_no.trim().toUpperCase();
              const isFreeDigitalInspect =
                isVirtualInspect &&
                (inspectRefKey === "FREE-DIGITAL" ||
                  (inspectReg.reward_tier === "digital_free" &&
                    Number(inspectReg.total_fee_php ?? 0) === 0));
              const hideSingletInspect =
                isVirtualInspect &&
                (!inspectReg.shirt_size_code ||
                  inspectReg.shirt_size_code === "N/A" ||
                  (activeEvent.singlet_enabled === false &&
                    activeEvent.finisher_shirt_enabled === false));

              return (
                <div
                  className={`p-5 grid grid-cols-1 gap-6 items-start ${
                    isFreeDigitalInspect ? "" : "md:grid-cols-2"
                  }`}
                >
                  {!isFreeDigitalInspect && (
                    <div className="min-w-0 w-full rounded-xl bg-paper-50 border border-paper-200 p-3 flex flex-col items-center justify-center min-h-[280px]">
                      {inspectReg.receipt_url ? (
                        <SignedPrivateImage
                          urlOrPath={inspectReg.receipt_url}
                          alt={`GCash receipt for ${inspectReg.full_name}`}
                          imgClassName="block w-full h-auto min-h-[240px] max-h-[480px] object-contain rounded-lg bg-white"
                          loadingClassName="w-full min-h-[280px] rounded-lg bg-paper-200 animate-pulse"
                          fallbackText="Could not load private receipt screenshot. Refresh or check access permissions."
                        />
                      ) : (
                        <div className="py-20 text-sm text-slate-500">
                          No receipt screenshot attached
                        </div>
                      )}
                    </div>
                  )}

                  <div className="min-w-0 space-y-4">
                    {isFreeDigitalInspect ? (
                      <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 space-y-1.5 tabular-nums">
                        <p className="text-xs text-indigo-800 font-semibold">
                          Entry Type
                        </p>
                        <p className="text-xl font-extrabold text-slate-900">
                          Free Digital (₱0)
                        </p>
                        <p className="text-sm text-slate-700">
                          Digital E-Bib #:{" "}
                          <span className="font-mono font-bold text-slate-900">
                            {inspectReg.bib_number || "Pending"}
                          </span>
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-gcash-soft border border-blue-200 p-4 space-y-1 tabular-nums">
                        <p className="text-xs text-gcash-dark font-semibold">
                          Submitted GCash Reference &amp; Total
                        </p>
                        <p className="text-xl font-extrabold text-slate-900">
                          {inspectReg.gcash_ref_no}
                        </p>
                        <p className="text-sm text-slate-700">
                          Runner total:{" "}
                          <span className="font-bold text-slate-900">
                            {formatPhp(inspectReg.total_fee_php)}
                          </span>{" "}
                          ({formatPhp(inspectReg.race_fee_php)}
                          {activeEvent.organizer_absorbs_admin_fee
                            ? " · all-in"
                            : ` + ${formatPhp(inspectReg.admin_fee_php)} admin`}
                          {(inspectReg.shipping_fee_php ?? 0) > 0
                            ? ` + ${formatPhp(inspectReg.shipping_fee_php ?? 0)} ship`
                            : ""}
                          )
                        </p>
                        {inspectReg.promo_free_slot && (
                          <p className="text-xs font-bold text-emerald-700">
                            10+1 Promo Free Race Slot (admin fee still billed)
                          </p>
                        )}
                        {inspectReg.group_id && (
                          <p className="text-xs text-slate-600">
                            Group Batch: {inspectReg.group_id}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="text-sm space-y-1.5 text-slate-700">
                      <p>
                        Category:{" "}
                        <span className="font-semibold text-slate-900">
                          {inspectReg.category_name}
                        </span>
                      </p>
                      {!hideSingletInspect && (
                        <p>
                          {activeEvent.singlet_enabled === false &&
                          activeEvent.finisher_shirt_enabled !== false
                            ? "Finisher Shirt Size"
                            : "Singlet Size"}
                          :{" "}
                          <span className="font-semibold text-slate-900">
                            {inspectReg.shirt_size_code}
                          </span>
                        </p>
                      )}
                      {activeEvent.singlet_enabled !== false &&
                        activeEvent.finisher_shirt_enabled !== false &&
                        inspectReg.finisher_shirt_size && (
                          <p className="flex flex-wrap items-center gap-1.5">
                            <span>
                              Finisher Shirt Size:{" "}
                              <span className="font-semibold text-slate-900">
                                {inspectReg.finisher_shirt_size}
                              </span>
                            </span>
                            {inspectReg.finisher_shirt_size !==
                              inspectReg.shirt_size_code && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold uppercase tracking-wide">
                                Different from singlet
                              </span>
                            )}
                          </p>
                        )}
                      {!isVirtualInspect && (
                        <p>
                          Claiming:{" "}
                          <span className="font-semibold text-slate-900">
                            {inspectReg.claiming_method === "shipping"
                              ? "Ship Race Kit"
                              : "Booth Pickup"}
                          </span>
                        </p>
                      )}
                      {inspectReg.claiming_method === "shipping" &&
                        inspectReg.shipping_address && (
                          <p className="text-xs bg-paper-50 border border-paper-200 rounded-lg p-2 text-slate-700">
                            <span className="font-semibold text-slate-900">
                              Delivery Address:
                            </span>{" "}
                            {inspectReg.shipping_address}
                          </p>
                        )}
                      {inspectReg.discount_type &&
                        inspectReg.discount_type !== "none" && (
                          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 space-y-2">
                            <p className="text-xs font-bold text-emerald-900">
                              Discount: {inspectReg.discount_type.toUpperCase()} (-
                              {formatPhp(inspectReg.discount_amount_php ?? 0)}) · ID #
                              {inspectReg.discount_id_number}
                            </p>
                            {inspectReg.discount_id_url && (
                              <SignedPrivateImage
                                urlOrPath={inspectReg.discount_id_url}
                                alt="Runner discount ID"
                                imgClassName="w-full max-h-36 object-contain rounded border border-emerald-200 bg-white"
                                loadingClassName="w-full h-24 rounded bg-emerald-100 animate-pulse"
                                fallbackText="Could not load private discount ID."
                              />
                            )}
                          </div>
                        )}
                      <p>
                        Contact:{" "}
                        <span className="font-semibold text-slate-900">
                          {inspectReg.phone} · {inspectReg.email}
                        </span>
                      </p>
                      <p>
                        Waiver accepted:{" "}
                        <span className="font-semibold text-emerald-700">
                          {formatTimestamp(inspectReg.waiver_accepted_at)}
                        </span>
                      </p>
                    </div>

                    {!isFreeDigitalInspect && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {isVirtualInspect ? "Digital E-Bib #" : "Assign Race Bib #"}
                        </label>
                        <input
                          type="text"
                          value={bibInput}
                          disabled={inspectReg.kit_claimed}
                          onChange={(e) => setBibInput(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold tabular-nums disabled:bg-paper-100 disabled:text-slate-500"
                        />
                      </div>
                    )}

                    {emailNotice && (
                      <div
                        className={`rounded-xl border p-3 text-xs font-medium ${
                          emailNotice.kind === "success"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-amber-50 border-amber-200 text-amber-900"
                        }`}
                      >
                        {emailNotice.text}
                      </div>
                    )}

                    {!isFreeDigitalInspect &&
                      (inspectReg.kit_claimed ? (
                        <div className="rounded-xl bg-track-50 border border-track-200 p-3.5 text-xs text-track-900 font-medium">
                          Race kit already claimed on{" "}
                          <span className="font-bold">
                            {formatTimestamp(inspectReg.kit_claimed_at)}
                          </span>
                          . Approve and Reject actions are locked to prevent accidental
                          changes.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={processingId === inspectReg.id}
                            onClick={() => handleApprove(inspectReg, bibInput)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve &amp; Assign Bib
                          </button>
                          {!isVirtualInspect && inspectReg.status === "approved" && (
                            <button
                              type="button"
                              disabled={claimingId === inspectReg.id}
                              onClick={() => handleClaimKit(inspectReg)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-50"
                            >
                              Mark Kit Claimed ✓
                            </button>
                          )}
                        </div>
                      ))}

                    {(inspectReg.status === "approved" ||
                      inspectReg.status === "rejected") && (
                      <button
                        type="button"
                        disabled={processingId === inspectReg.id}
                        onClick={() =>
                          sendStaffEmailNotification(
                            inspectReg.status === "approved"
                              ? "approved"
                              : "rejected",
                            inspectReg.registration_code,
                            inspectReg.email
                          )
                        }
                        className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-paper-100 text-slate-700 text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                      >
                        Resend{" "}
                        {inspectReg.status === "approved"
                          ? "Approval"
                          : "Rejection"}{" "}
                        Email to {inspectReg.email}
                      </button>
                    )}

                    {!isFreeDigitalInspect && !inspectReg.kit_claimed && (
                      <div className="pt-3 border-t border-paper-200 space-y-2">
                        <label className="block text-xs font-semibold text-slate-600">
                          Rejection Reason (if invalid or duplicate)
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
                          disabled={processingId === inspectReg.id}
                          onClick={() => handleReject(inspectReg)}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-sm font-bold transition-colors duration-150 disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject Registration
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete registration"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-xl text-slate-900">
                  Delete Registration?
                </h3>
                <p className="text-sm text-slate-700">
                  Permanently delete{" "}
                  <strong>{deleteTarget.full_name}</strong> (
                  <span className="font-mono font-semibold">
                    {deleteTarget.registration_code}
                  </span>
                  )? This cannot be undone.
                </p>
                <p className="text-xs text-slate-500">
                  Any linked virtual run logs and private proof/receipt files will also be removed.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-paper-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingId === deleteTarget.id}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingId === deleteTarget.id
                  ? "Deleting..."
                  : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminTourWalkthrough
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        initialMode={activeEvent?.event_type === "virtual" ? "virtual" : "regular"}
      />
    </div>
  );
}
