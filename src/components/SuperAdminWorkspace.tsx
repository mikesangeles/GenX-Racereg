"use client";

import {
  Archive,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Inbox,
  PlusCircle,
  Receipt,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  Users
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SignedPrivateImage } from "@/components/SignedPrivateImage";
import {
  deleteEventById,
  deleteOnboardingSubmission,
  listAllEventsForAdmin,
  listEventRegistrations,
  listOnboardingSubmissions,
  listOrganizers,
  updateEventFeatured,
  updateEventPlatformFeePaid,
  updateEventStatus,
  updateOnboardingStatus
} from "@/lib/data-service";
import {
  buildEventEarningsCsv,
  buildOrganizerInvoiceText,
  formatEventDate,
  formatEventDateRange,
  formatPhp,
  formatTimestamp,
  isBillableRegistration
} from "@/lib/format";
import type {
  EventBillingRow,
  EventWithConfig,
  OnboardingStatus,
  OnboardingSubmissionRecord,
  OrganizerAccount,
  RegistrationRecord
} from "@/lib/types";
import { EventEditorForm } from "./EventEditorForm";
import { OrganizerManager } from "./OrganizerManager";
import { QuickPitchDemoCard } from "./QuickPitchDemoCard";
import { OrganizerWorkspace } from "./OrganizerWorkspace";

interface SuperAdminWorkspaceProps {
  isDemoMode: boolean;
  staffUserId?: string;
}

export function SuperAdminWorkspace({
  isDemoMode,
  staffUserId
}: SuperAdminWorkspaceProps) {
  const [section, setSection] = useState<
    "billing" | "onboarding" | "editor" | "organizers" | "registrations"
  >("billing");

  const [events, setEvents] = useState<EventWithConfig[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [organizers, setOrganizers] = useState<OrganizerAccount[]>([]);
  const [onboardingList, setOnboardingList] = useState<
    OnboardingSubmissionRecord[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editingEvent, setEditingEvent] = useState<EventWithConfig | null>(
    null
  );
  const [manageEventId, setManageEventId] = useState<string>("");
  const [settledDrafts, setSettledDrafts] = useState<Record<string, number>>(
    {}
  );
  const [savingFeeId, setSavingFeeId] = useState("");
  const [savingFeaturedId, setSavingFeaturedId] = useState("");
  const [archivingEventId, setArchivingEventId] = useState("");
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState("");
  const [deletingEventId, setDeletingEventId] = useState("");
  const [confirmDeleteOnboardingId, setConfirmDeleteOnboardingId] =
    useState("");
  const [deletingOnboardingId, setDeletingOnboardingId] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [excludePastEvents, setExcludePastEvents] = useState(false);
  const [eventTypeFilter, setEventTypeFilter] = useState<"all" | "regular" | "virtual">("all");
  const requestIdRef = useRef(0);

  const refreshAll = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError("");
    try {
      const [evList, regList, orgList, onbList] = await Promise.all([
        listAllEventsForAdmin(),
        listEventRegistrations(),
        listOrganizers().catch(() => []),
        listOnboardingSubmissions().catch(() => [])
      ]);
      if (requestId !== requestIdRef.current) return;
      setEvents(evList);
      setRegistrations(regList);
      setOrganizers(orgList);
      setOnboardingList(onbList);
      setManageEventId((prev) => prev || evList[0]?.id || "");
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(
        err instanceof Error ? err.message : "Could not load platform data."
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const billingByEvent = useMemo(() => {
    const map = new Map<string, EventBillingRow>();
    for (const ev of events) {
      const evRegs = registrations.filter((r) => r.event_id === ev.id);
      const pending = evRegs.filter((r) => r.status === "pending").length;
      const approvedRegs = evRegs.filter((r) => r.status === "approved");
      const approved = approvedRegs.length;
      const billableApproved =
        ev.event_type === "virtual"
          ? approvedRegs.filter(isBillableRegistration).length
          : approved;
      const rejected = evRegs.filter((r) => r.status === "rejected").length;
      const claimed = evRegs.filter((r) => r.kit_claimed).length;
      const totalDue = billableApproved * ev.admin_fee_php;
      const paid = ev.platform_fee_paid_php ?? 0;
      const grossRunnerPayments = approvedRegs.reduce(
        (sum, r) => sum + r.total_fee_php,
        0
      );

      map.set(ev.id, {
        event_id: ev.id,
        pending_count: pending,
        approved_count: approved,
        rejected_count: rejected,
        claimed_count: claimed,
        admin_fee_php: ev.admin_fee_php,
        total_fee_due_php: totalDue,
        platform_fee_paid_php: paid,
        balance_due_php: Math.max(0, totalDue - paid),
        gross_runner_payments_php: grossRunnerPayments
      });
    }
    return map;
  }, [events, registrations]);

  const virtualBillingCountsByEvent = useMemo(() => {
    const map = new Map<string, { billable: number; freeExempt: number }>();
    for (const ev of events) {
      if (ev.event_type !== "virtual") continue;
      const approvedRegs = registrations.filter(
        (r) => r.event_id === ev.id && r.status === "approved"
      );
      const billable = approvedRegs.filter(isBillableRegistration).length;
      const freeExempt = Math.max(0, approvedRegs.length - billable);
      map.set(ev.id, { billable, freeExempt });
    }
    return map;
  }, [events, registrations]);

  const virtualCollectedByEvent = useMemo(() => {
    const paidStatuses = new Set([
      "preorder_paid",
      "in_production",
      "packed",
      "shipped",
      "delivered"
    ]);
    const map = new Map<string, number>();
    for (const ev of events) {
      if (ev.event_type !== "virtual") continue;
      const sum = registrations
        .filter(
          (r) =>
            r.event_id === ev.id &&
            (r.reward_tier === "medal_only" || r.reward_tier === "medal_shirt") &&
            paidStatuses.has(String(r.fulfillment_status || ""))
        )
        .reduce((acc, r) => acc + Number(r.total_fee_php ?? 0), 0);
      map.set(ev.id, Math.round(sum));
    }
    return map;
  }, [events, registrations]);

  const visibleEvents = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return events.filter((ev) => {
      const evType = ev.event_type === "virtual" ? "virtual" : "regular";
      if (eventTypeFilter !== "all" && evType !== eventTypeFilter) return false;
      if (!excludePastEvents) return true;
      if (ev.status === "archived" || ev.status === "closed") return false;
      const eventTime = new Date(ev.event_date).getTime();
      if (!Number.isNaN(eventTime) && eventTime < cutoff) return false;
      return true;
    });
  }, [events, excludePastEvents, eventTypeFilter]);



  const totals = useMemo(() => {
    let approvedRunners = 0;
    let pendingReviews = 0;
    let totalDuePhp = 0;
    let totalPaidPhp = 0;

    for (const ev of visibleEvents) {
      const row = billingByEvent.get(ev.id);
      if (!row) continue;
      approvedRunners += row.approved_count;
      pendingReviews += row.pending_count;
      totalDuePhp += row.total_fee_due_php;
      totalPaidPhp += row.platform_fee_paid_php;
    }

    return {
      eventsCount: visibleEvents.length,
      approvedRunners,
      pendingReviews,
      totalDuePhp,
      totalPaidPhp,
      balanceDuePhp: Math.max(0, totalDuePhp - totalPaidPhp)
    };
  }, [billingByEvent, visibleEvents]);

  const handleDownloadEarningsCsv = () => {
    const entries = visibleEvents.map((ev) => ({
      event: ev,
      billing: billingByEvent.get(ev.id) ?? {
        event_id: ev.id,
        pending_count: 0,
        approved_count: 0,
        rejected_count: 0,
        claimed_count: 0,
        admin_fee_php: ev.admin_fee_php,
        total_fee_due_php: 0,
        platform_fee_paid_php: ev.platform_fee_paid_php ?? 0,
        balance_due_php: 0,
        gross_runner_payments_php: 0
      }
    }));
    const csv = buildEventEarningsCsv(entries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `genx-racereg-earnings-${
      excludePastEvents ? "ongoing" : "all"
    }-${stamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveFeePaid = async (eventId: string) => {
    const val = settledDrafts[eventId];
    if (val === undefined) return;
    setSavingFeeId(eventId);
    setError("");
    try {
      await updateEventPlatformFeePaid(eventId, val);
      await refreshAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save settled fee."
      );
    } finally {
      setSavingFeeId("");
    }
  };

  const handleToggleArchive = async (ev: EventWithConfig) => {
    setArchivingEventId(ev.id);
    setError("");
    try {
      const nextStatus = ev.status === "archived" ? "published" : "archived";
      await updateEventStatus(ev.id, nextStatus);
      await refreshAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update race status."
      );
    } finally {
      setArchivingEventId("");
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    setDeletingEventId(eventId);
    setError("");
    try {
      await deleteEventById(eventId);
      setConfirmDeleteEventId("");
      await refreshAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete race."
      );
    } finally {
      setDeletingEventId("");
    }
  };

  const featuredCount = useMemo(
    () => events.filter((e) => Boolean(e.is_featured)).length,
    [events]
  );

  const handleToggleFeatured = async (ev: EventWithConfig) => {
    setError("");
    const nextFeatured = !ev.is_featured;
    if (nextFeatured && featuredCount >= 3) {
      setError("Unpin one featured event first — maximum 3 featured races.");
      return;
    }
    setSavingFeaturedId(ev.id);
    try {
      const usedOrders = new Set(
        events
          .filter((e) => e.id !== ev.id && e.is_featured && e.featured_order)
          .map((e) => e.featured_order as number)
      );
      const defaultOrder = nextFeatured
        ? ([1, 2, 3].find((n) => !usedOrders.has(n)) ?? 3)
        : null;
      await updateEventFeatured(ev.id, nextFeatured, defaultOrder);
      await refreshAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update featured status."
      );
    } finally {
      setSavingFeaturedId("");
    }
  };

  const handleChangeFeaturedOrder = async (
    ev: EventWithConfig,
    order: number
  ) => {
    setError("");
    setSavingFeaturedId(ev.id);
    try {
      await updateEventFeatured(ev.id, true, order);
      await refreshAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update featured order."
      );
    } finally {
      setSavingFeaturedId("");
    }
  };

  const copyInvoice = async (ev: EventWithConfig, billing: EventBillingRow) => {
    const text = buildOrganizerInvoiceText(ev, billing);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(`inv-${ev.id}`);
      setTimeout(() => setCopiedId(""), 2200);
    } catch {
      // Ignore
    }
  };

  const copyShareUrl = async (ev: EventWithConfig) => {
    const url = `${window.location.origin}/r/${ev.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(`link-${ev.id}`);
      setTimeout(() => setCopiedId(""), 2200);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Super Admin sections"
          className="inline-flex flex-wrap p-1 rounded-xl bg-white border border-paper-200 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === "billing"}
            onClick={() => setSection("billing")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              section === "billing"
                ? "bg-abyss text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Receipt className="w-4 h-4" />
            Billing &amp; Events
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === "onboarding"}
            onClick={() => setSection("onboarding")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              section === "onboarding"
                ? "bg-abyss text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Inbox className="w-4 h-4" />
            Onboarding
            {onboardingList.filter((o) => o.status === "pending").length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-track-400 text-abyss text-xs font-extrabold">
                {onboardingList.filter((o) => o.status === "pending").length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === "editor"}
            onClick={() => {
              setEditingEvent(null);
              setSection("editor");
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              section === "editor"
                ? "bg-abyss text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            New Event (5-Min Setup)
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === "organizers"}
            onClick={() => setSection("organizers")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              section === "organizers"
                ? "bg-abyss text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-4 h-4" />
            Organizer Logins
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === "registrations"}
            onClick={() => setSection("registrations")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 ${
              section === "registrations"
                ? "bg-abyss text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Manage Runners
          </button>
        </div>

        <button
          type="button"
          onClick={() => refreshAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-paper-200 hover:border-slate-300 text-sm font-semibold text-slate-800 transition-colors duration-150 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {section === "billing" && (
        <div className="space-y-6">
          <QuickPitchDemoCard onCreated={refreshAll} />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-paper-200 p-4">
              <p className="text-xs font-medium text-slate-500">Total Events</p>
              <p className="font-display font-extrabold text-3xl text-slate-900 tabular-nums mt-1">
                {totals.eventsCount}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-paper-200 p-4">
              <p className="text-xs font-medium text-slate-500">
                Approved Runners
              </p>
              <p className="font-display font-extrabold text-3xl text-emerald-700 tabular-nums mt-1">
                {totals.approvedRunners}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {totals.pendingReviews} pending review
              </p>
            </div>
            <div className="rounded-2xl bg-abyss text-white p-4">
              <p className="text-xs text-slate-300">
                Total Web Admin Fees Earned
              </p>
              <p className="font-display font-extrabold text-3xl text-track-300 tabular-nums mt-1">
                {formatPhp(totals.totalDuePhp)}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-paper-200 p-4">
              <p className="text-xs font-medium text-slate-500">
                Unsettled Balance Due
              </p>
              <p className="font-display font-extrabold text-3xl text-slate-900 tabular-nums mt-1">
                {formatPhp(totals.balanceDuePhp)}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Settled: {formatPhp(totals.totalPaidPhp)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-paper-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-2xl text-slate-900">
                  Event Billing Ledger (Approved Runners × Web Admin Fee)
                </h2>
                <p className="text-xs text-slate-500">
                  Track organizer invoices cleanly with zero upfront setup fee.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex p-0.5 rounded-xl bg-paper-100 border border-paper-200">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "regular", label: "Regular" },
                      { id: "virtual", label: "Virtual" }
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setEventTypeFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors duration-150 ${
                        eventTypeFilter === tab.id
                          ? "bg-abyss text-track-300"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-paper-200 bg-paper-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={excludePastEvents}
                    onChange={(e) => setExcludePastEvents(e.target.checked)}
                    className="w-3.5 h-3.5 accent-track-700"
                  />
                  Exclude past events (ongoing only)
                </label>
                <button
                  type="button"
                  disabled={loading || visibleEvents.length === 0}
                  onClick={handleDownloadEarningsCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold transition-colors duration-150 disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  Download Earnings CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvent(null);
                    setSection("editor");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-bold transition-colors duration-150"
                >
                  <PlusCircle className="w-4 h-4" />
                  Create race event
                </button>
              </div>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-slate-600">
                Loading events and billing totals...
              </div>
            ) : visibleEvents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                {excludePastEvents
                  ? 'No ongoing events match the current filter. Uncheck "Exclude past events" to view all events.'
                  : eventTypeFilter === "virtual"
                    ? "No virtual events yet. Create one under New Event (5-Min Setup)."
                    : eventTypeFilter === "regular"
                      ? "No in-person events yet. Create one under New Event (5-Min Setup)."
                      : "No events yet. Create one under New Event (5-Min Setup)."}
              </div>
            ) : (
              <div className="divide-y divide-paper-200">
                {visibleEvents.map((ev) => {
                  const bill = billingByEvent.get(ev.id) ?? {
                    event_id: ev.id,
                    pending_count: 0,
                    approved_count: 0,
                    rejected_count: 0,
                    claimed_count: 0,
                    admin_fee_php: ev.admin_fee_php,
                    total_fee_due_php: 0,
                    platform_fee_paid_php: ev.platform_fee_paid_php ?? 0,
                    balance_due_php: 0,
                    gross_runner_payments_php: 0
                  };
                  const currentPaidDraft =
                    settledDrafts[ev.id] ?? bill.platform_fee_paid_php;

                  return (
                    <div
                      key={ev.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-slate-900">
                            {ev.title}
                          </h3>
                          {ev.is_featured && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase tracking-wide">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-600" />
                              Featured{ev.featured_order ? ` #${ev.featured_order}` : ""}
                            </span>
                          )}
                          <span className="text-xs font-semibold text-slate-500 capitalize">
                            ({ev.status})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                              ev.organizer_absorbs_admin_fee
                                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {ev.organizer_absorbs_admin_fee
                              ? "All-in (Organizer Absorbs)"
                              : "Pass-through (Runner Pays)"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={savingFeaturedId === ev.id}
                            onClick={() => handleToggleFeatured(ev)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-50 ${
                              ev.is_featured
                                ? "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100"
                                : "bg-white border-slate-200 text-slate-600 hover:border-amber-300 hover:text-amber-800"
                            }`}
                          >
                            <Star
                              className={`w-3 h-3 ${
                                ev.is_featured ? "fill-amber-500 text-amber-600" : ""
                              }`}
                            />
                            {ev.is_featured
                              ? "Unpin Featured"
                              : `Feature on Homepage (${featuredCount}/3)`}
                          </button>
                          {ev.is_featured && (
                            <select
                              aria-label="Featured position"
                              disabled={savingFeaturedId === ev.id}
                              value={ev.featured_order ?? 1}
                              onChange={(e) =>
                                handleChangeFeaturedOrder(
                                  ev,
                                  Number(e.target.value)
                                )
                              }
                              className="px-2 py-0.5 rounded-lg border border-amber-300 bg-amber-50/70 text-[11px] font-bold text-amber-950"
                            >
                              <option value={1}>Position #1</option>
                              <option value={2}>Position #2</option>
                              <option value={3}>Position #3</option>
                            </select>
                          )}
                        </div>
                        <p className="text-sm text-slate-600">
                          {ev.organizer_name} · {formatEventDateRange(ev)} ·{" "}
                          {ev.city}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                          <Link
                            href={`/r/${ev.slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 font-semibold text-track-700 hover:text-abyss"
                          >
                            /r/{ev.slug}
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => copyShareUrl(ev)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
                          >
                            {copiedId === `link-${ev.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedId === `link-${ev.id}`
                              ? "URL copied"
                              : "Copy share link"}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 tabular-nums">
                        <div className="rounded-xl bg-paper-50 border border-paper-200 px-3.5 py-2.5 text-sm">
                          <p className="text-xs text-slate-500">
                            {ev.event_type === "virtual"
                              ? (() => {
                                  const vc = virtualBillingCountsByEvent.get(
                                    ev.id
                                  ) ?? { billable: 0, freeExempt: 0 };
                                  if (vc.freeExempt > 0) {
                                    return `${vc.billable} billable × ${formatPhp(bill.admin_fee_php)} (${vc.freeExempt} Free Digital exempt)`;
                                  }
                                  return `${vc.billable} billable × ${formatPhp(bill.admin_fee_php)}`;
                                })()
                              : `${bill.approved_count} approved × ${formatPhp(bill.admin_fee_php)}`}
                          </p>
                          <p className="font-bold text-slate-900">
                            Fee Due: {formatPhp(bill.total_fee_due_php)}
                          </p>
                          {ev.event_type === "virtual" && (
                            <p className="text-xs font-bold text-emerald-700">
                              Total Collected:{" "}
                              {formatPhp(virtualCollectedByEvent.get(ev.id) ?? 0)}
                            </p>
                          )}
                          <p className="text-xs text-slate-600">
                            Balance: {formatPhp(bill.balance_due_php)}
                          </p>
                          {(ev.referral_partner_name ||
                            (ev.referral_commission_php ?? 0) > 0) && (
                            <p className="text-xs font-semibold text-track-700 mt-1 pt-1 border-t border-paper-200">
                              Partner ({ev.referral_partner_name || "Referral"}):{" "}
                              {formatPhp(
                                bill.approved_count *
                                  (ev.referral_commission_php ?? 0)
                              )}{" "}
                              ({formatPhp(ev.referral_commission_php ?? 0)}/runner) · Net:{" "}
                              {formatPhp(
                                Math.max(
                                  0,
                                  bill.total_fee_due_php -
                                    bill.approved_count *
                                      (ev.referral_commission_php ?? 0)
                                )
                              )}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <label className="text-xs text-slate-500">
                            Settled ₱
                            <input
                              type="number"
                              min={0}
                              placeholder="0"
                              value={currentPaidDraft === 0 ? "" : currentPaidDraft}
                              onChange={(e) =>
                                setSettledDrafts((prev) => ({
                                  ...prev,
                                  [ev.id]:
                                    e.target.value === ""
                                      ? 0
                                      : Math.max(0, Number(e.target.value) || 0)
                                }))
                              }
                              className="block w-24 mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={savingFeeId === ev.id}
                            onClick={() => handleSaveFeePaid(ev.id)}
                            className="mt-4 px-3 py-1.5 rounded-lg bg-abyss hover:bg-petroleum-800 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            {savingFeeId === ev.id ? "..." : "Save"}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => copyInvoice(ev, bill)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
                          >
                            {copiedId === `inv-${ev.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copiedId === `inv-${ev.id}`
                              ? "Invoice copied"
                              : "Copy Invoice"}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingEvent(ev);
                              setSection("editor");
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setManageEventId(ev.id);
                              setSection("registrations");
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-semibold transition-colors duration-150"
                          >
                            Runners ({bill.pending_count} pending)
                          </button>

                          <button
                            type="button"
                            disabled={
                              archivingEventId === ev.id ||
                              deletingEventId === ev.id
                            }
                            onClick={() => handleToggleArchive(ev)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-paper-50 text-slate-700 text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                          >
                            {ev.status === "archived" ? (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" />
                                {archivingEventId === ev.id
                                  ? "Restoring..."
                                  : "Republish"}
                              </>
                            ) : (
                              <>
                                <Archive className="w-3.5 h-3.5" />
                                {archivingEventId === ev.id
                                  ? "Archiving..."
                                  : "Archive"}
                              </>
                            )}
                          </button>

                          {confirmDeleteEventId === ev.id ? (
                            <>
                              <button
                                type="button"
                                disabled={deletingEventId === ev.id}
                                onClick={() => handleDeleteEvent(ev.id)}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                              >
                                {deletingEventId === ev.id
                                  ? "Deleting..."
                                  : "Confirm Delete"}
                              </button>
                              <button
                                type="button"
                                disabled={deletingEventId === ev.id}
                                onClick={() => setConfirmDeleteEventId("")}
                                className="px-3 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-paper-50 text-xs font-semibold"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={
                                archivingEventId === ev.id ||
                                deletingEventId === ev.id
                              }
                              onClick={() => setConfirmDeleteEventId(ev.id)}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {section === "onboarding" && (
        <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-paper-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-2xl text-slate-900">
                Organizer Onboarding Requests
              </h2>
              <p className="text-xs text-slate-500">
                Submissions from /onboard automatically create a Draft event ready for your review.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const onboardUrl = `${window.location.origin}/onboard`;
                  const draft = [
                    `Hi! Ready to launch your race registration page on GenX-Racereg (₱0 upfront setup, 0% GCash gateway fee).`,
                    ``,
                    `You can submit everything in 5 minutes using our onboarding link:`,
                    onboardUrl,
                    ``,
                    `Or, if you prefer to send everything here on Messenger, just fill in and reply with this template:`,
                    ``,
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
                    `Web admin fee is ₱30 per approved runner (settled weekly or per milestone within 48 hrs; pending/rejected cost ₱0). All GCash payments go directly to your account, and you are solely responsible for event permits, safety, entitlements, and refunds. Please reply "AGREED" to confirm!`
                  ].join("\n");
                  try {
                    await navigator.clipboard.writeText(draft);
                    setCopiedId("onboard-draft");
                    setTimeout(() => setCopiedId(""), 2500);
                  } catch {
                    // Ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-bold transition-colors duration-150"
              >
                {copiedId === "onboard-draft" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === "onboard-draft"
                  ? "Client Draft Copied!"
                  : "Copy Client Kickoff Message"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `${window.location.origin}/onboard`
                    );
                    setCopiedId("onboard-link");
                    setTimeout(() => setCopiedId(""), 2200);
                  } catch {
                    // Ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-track-300 text-xs font-bold transition-colors duration-150"
              >
                {copiedId === "onboard-link" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === "onboard-link"
                  ? "Copied /onboard link"
                  : "Copy /onboard Share Link"}
              </button>
            </div>
          </div>

          {onboardingList.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              No onboarding submissions yet. Share your <code>/onboard</code> link with organizers to receive their assets and event details automatically.
            </div>
          ) : (
            <div className="divide-y divide-paper-200">
              {onboardingList.map((sub) => {
                const draftEvent = sub.event_id
                  ? events.find((e) => e.id === sub.event_id)
                  : undefined;

                return (
                  <div key={sub.id} className="p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-slate-900">
                            {sub.event_title}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                              sub.status === "pending"
                                ? "bg-amber-100 text-amber-900"
                                : sub.status === "published"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {sub.status}
                          </span>
                          {sub.request_promo_kit && (
                            <span className="px-2 py-0.5 rounded-full bg-track-300/30 text-track-800 text-xs font-bold">
                              Needs Free Poster + 15s Teaser
                            </span>
                          )}
                          {sub.agreement_accepted && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                              Agreement Signed{" "}
                              {sub.agreement_accepted_at
                                ? `(${formatTimestamp(
                                    sub.agreement_accepted_at
                                  )})`
                                : "✓"}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-700">
                          <strong>{sub.organizer_name}</strong> ·{" "}
                          {sub.organizer_email} · {sub.organizer_contact}
                        </p>
                        {sub.organizer_messenger_url && (
                          <p className="text-xs">
                            <a
                              href={sub.organizer_messenger_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-gcash-dark hover:underline"
                            >
                              Message Organizer on Messenger / FB
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </p>
                        )}
                        <p className="text-xs text-slate-500">
                          {sub.event_date
                            ? formatEventDate(sub.event_date)
                            : "TBD"}{" "}
                          · {sub.venue}, {sub.city} · Submitted{" "}
                          {formatTimestamp(sub.created_at)}
                        </p>
                        {sub.notes && (
                          <p className="text-xs bg-paper-50 border border-paper-200 rounded-lg p-2.5 text-slate-700 mt-1">
                            <strong>Notes:</strong> {sub.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {draftEvent && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEvent(draftEvent);
                              setSection("editor");
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-bold"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Open Draft in Editor
                          </button>
                        )}
                        {(["reviewed", "published"] as OnboardingStatus[]).map(
                          (nextStatus) =>
                            sub.status !== nextStatus && (
                              <button
                                key={nextStatus}
                                type="button"
                                onClick={async () => {
                                  await updateOnboardingStatus(
                                    sub.id,
                                    nextStatus
                                  );
                                  await refreshAll();
                                }}
                                className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-paper-50 text-slate-700 text-xs font-semibold capitalize"
                              >
                                Mark {nextStatus}
                              </button>
                            )
                        )}
                        {confirmDeleteOnboardingId === sub.id ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingOnboardingId === sub.id}
                              onClick={async () => {
                                setDeletingOnboardingId(sub.id);
                                setError("");
                                try {
                                  await deleteOnboardingSubmission(sub.id);
                                  setConfirmDeleteOnboardingId("");
                                  await refreshAll();
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : "Could not delete onboarding submission."
                                  );
                                } finally {
                                  setDeletingOnboardingId("");
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {deletingOnboardingId === sub.id
                                ? "Deleting..."
                                : "Confirm Delete"}
                            </button>
                            <button
                              type="button"
                              disabled={deletingOnboardingId === sub.id}
                              onClick={() => setConfirmDeleteOnboardingId("")}
                              className="px-3 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-paper-50 text-xs font-semibold"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={deletingOnboardingId === sub.id}
                            onClick={() => setConfirmDeleteOnboardingId(sub.id)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    {(sub.poster_url ||
                      sub.gcash_qr_url ||
                      sub.organizer_id_url ||
                      (sub.entitlement_images &&
                        sub.entitlement_images.length > 0)) && (
                      <div className="flex flex-wrap gap-3 pt-1">
                        {sub.organizer_id_url && (
                          <SignedPrivateImage
                            urlOrPath={sub.organizer_id_url}
                            alt="Organizer Valid ID"
                            asLink
                            linkClassName="block rounded-xl border border-emerald-200 p-1.5 bg-emerald-50 text-center"
                            imgClassName="w-20 h-20 object-cover rounded-lg"
                            loadingClassName="w-20 h-20 rounded-lg bg-emerald-100 animate-pulse"
                            fallbackText="Gov ID unavailable"
                          >
                            <span className="block text-xs font-semibold text-emerald-900 mt-1">
                              Gov ID
                            </span>
                          </SignedPrivateImage>
                        )}
                        {sub.poster_url && (
                          <a
                            href={sub.poster_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-xl border border-paper-200 p-1.5 bg-paper-50 text-center"
                          >
                            <img
                              src={sub.poster_url}
                              alt="Poster"
                              className="w-20 h-20 object-cover rounded-lg"
                            />
                            <span className="block text-xs font-semibold text-slate-700 mt-1">
                              Poster
                            </span>
                          </a>
                        )}
                        {sub.gcash_qr_url && (
                          <a
                            href={sub.gcash_qr_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-xl border border-blue-200 p-1.5 bg-gcash-soft text-center"
                          >
                            <img
                              src={sub.gcash_qr_url}
                              alt="GCash QR"
                              className="w-20 h-20 object-contain rounded-lg bg-white"
                            />
                            <span className="block text-xs font-semibold text-gcash-dark mt-1">
                              GCash QR
                            </span>
                          </a>
                        )}
                        {sub.entitlement_images?.map((img, i) => (
                          <a
                            key={`sub-img-${i}`}
                            href={img.image_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-xl border border-paper-200 p-1.5 bg-paper-50 text-center"
                          >
                            <img
                              src={img.image_url}
                              alt={img.label}
                              className="w-20 h-20 object-cover rounded-lg"
                            />
                            <span className="block text-xs font-semibold text-slate-700 mt-1 truncate max-w-[80px]">
                              {img.label}
                            </span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === "editor" && (
        <EventEditorForm
          initialEvent={editingEvent}
          onSaved={async () => {
            await refreshAll();
            setEditingEvent(null);
            setSection("billing");
          }}
          onCancel={() => {
            setEditingEvent(null);
            setSection("billing");
          }}
        />
      )}

      {section === "organizers" && (
        <OrganizerManager
          events={events}
          organizers={organizers}
          isDemoMode={isDemoMode}
          onChanged={refreshAll}
        />
      )}

      {section === "registrations" && (
        <OrganizerWorkspace
          events={events}
          initialEventId={manageEventId}
          staffUserId={staffUserId}
          onDataChanged={refreshAll}
          allowAutoTour={false}
          isSuperAdmin
        />
      )}
    </div>
  );
}
