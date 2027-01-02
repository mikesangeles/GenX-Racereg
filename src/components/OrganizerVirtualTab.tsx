"use client";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  Package,
  RefreshCw,
  Trophy,
  X,
  XCircle
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CertificateTemplateEditor } from "@/components/CertificateTemplateEditor";
import { EbibTemplateEditor } from "@/components/EbibTemplateEditor";
import { OrganizerSpotlightQueue } from "@/components/OrganizerSpotlightQueue";
import { SignedPrivateImage } from "@/components/SignedPrivateImage";
import { formatPhp, formatTimestamp } from "@/lib/format";
import type {
  EventWithConfig,
  FulfillmentStatus,
  RegistrationRecord,
  VirtualRunLogRecord
} from "@/lib/types";
import {
  FULFILLMENT_STATUS_LABELS,
  buildClubStandingsCsv,
  buildCourierWaybillCsv,
  buildRunLogsAuditCsv,
  buildSupplierOrderCsv,
  formatPace,
  formatPhtFileStamp,
  formatSecondsToHms
} from "@/lib/virtual";

interface OrganizerVirtualTabProps {
  event: EventWithConfig;
  registrations: RegistrationRecord[];
  onRefreshRegistrations?: () => void;
  refreshSignal?: number;
}

interface VirtualKpis {
  totalRegistered: number;
  waitlistCount: number;
  verifiedFinishers: number;
  paidUpgrades: number;
  totalCollected: number;
  totalVerifiedKm: number;
  pendingProofLogs: number;
}

function downloadCsv(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatRewardTierLabel(tier?: string | null): string {
  switch (tier) {
    case "medal_shirt":
      return "Medal + Finisher Shirt";
    case "medal_only":
      return "Medal Only";
    case "digital_free":
      return "Free Digital";
    default:
      return "Standard";
  }
}

function extractShippingRegion(reg: RegistrationRecord): string {
  if (reg.shipping_region?.trim()) return reg.shipping_region.trim();
  const addr = reg.shipping_address || "";
  const match = addr.match(/\[Region:\s*([^\]]+)\]/i);
  if (match?.[1]?.trim()) return match[1].trim();
  if (/\b(ncr|metro\s*manila|quezon\s*city|makati|taguig|pasig|mandaluyong|pasay|manila|caloocan|las\s*pi[nñ]as|parañaque|paranaque|muntinlupa|marikina|valenzuela|malabon|navotas|san\s*juan|pateros)\b/i.test(addr)) {
    return "NCR";
  }
  if (/\b(mindanao|davao|cagayan\s*de\s*oro|cdo|zamboanga|general\s*santos|gensan|butuan|iligan|cotabato|bukidnon)\b/i.test(addr)) {
    return "Mindanao";
  }
  if (/\b(visayas|cebu|iloilo|bacolod|tacloban|bohol|dumaguete|ormoc|mandaue|lapu-lapu|negros|panay|leyte|samar)\b/i.test(addr)) {
    return "Visayas";
  }
  if (/\b(island|palawan|siargao|boracay|batanes|marinduque|romblon|catanduanes|camiguin|siquijor|mindoro)\b/i.test(addr)) {
    return "Island";
  }
  if (/\b(luzon|cavite|laguna|batangas|rizal|bulacan|pampanga|tarlac|pangasinan|bataan|zambales|baguio|benguet|albay|legazpi|naga|camarines|sorsogon|ilocos|la\s*union|cagayan|isabela|nueva\s*ecija|quezon)\b/i.test(addr)) {
    return "Luzon";
  }
  return "—";
}

const FULFILLMENT_OPTIONS: FulfillmentStatus[] = [
  "none",
  "awaiting_upgrade_payment",
  "preorder_paid",
  "in_production",
  "packed",
  "shipped",
  "delivered"
];

export function OrganizerVirtualTab({
  event,
  registrations,
  onRefreshRegistrations,
  refreshSignal = 0
}: OrganizerVirtualTabProps) {
  const [logs, setLogs] = useState<VirtualRunLogRecord[]>([]);
  const [kpis, setKpis] = useState<VirtualKpis>({
    totalRegistered: 0,
    waitlistCount: 0,
    verifiedFinishers: 0,
    paidUpgrades: 0,
    totalCollected: 0,
    totalVerifiedKm: 0,
    pendingProofLogs: 0
  });
  const [loading, setLoading] = useState(true);
  const [logFilter, setLogFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [inspectLog, setInspectLog] = useState<VirtualRunLogRecord | null>(null);
  const [proofBgDark, setProofBgDark] = useState(true);
  const [inspectReceiptReg, setInspectReceiptReg] =
    useState<RegistrationRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Local fulfillment draft edits
  const [fulfillmentDrafts, setFulfillmentDrafts] = useState<
    Record<string, { status: FulfillmentStatus; courier: string; tracking: string }>
  >({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/virtual/admin?eventId=${encodeURIComponent(event.id)}&_ts=${Date.now()}`,
        {
          cache: "no-store",
          headers: { "Cache-Control": "no-store" }
        }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        kpis?: VirtualKpis;
        logs?: VirtualRunLogRecord[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not load virtual run data.");
      }
      if (json.kpis) setKpis(json.kpis);
      setLogs(json.logs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, [event.id]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 320);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleJumpToProofQueue = () => {
    setLogFilter("pending");
    const el = document.getElementById("run-proof-review-queue");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 3000);
  };

  const handleReviewLog = async (
    log: VirtualRunLogRecord,
    decision: "approved" | "rejected"
  ) => {
    setBusyId(log.id);
    setError("");
    try {
      const res = await fetch("/api/virtual/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          action: "review_log",
          logId: log.id,
          decision,
          rejectionReason: rejectReason
        })
      });
      const json = (await res.json()) as {
        ok?: boolean;
        verified_km?: number;
        virtual_finisher_verified?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not update run log.");
      }

      setInspectLog(null);
      setRejectReason("");
      showToast(
        decision === "approved"
          ? `Approved! Runner now at ${(json.verified_km ?? 0).toFixed(2)} km${
              json.virtual_finisher_verified ? " (Finisher Verified!)" : ""
            }`
          : "Run log rejected."
      );
      await loadData();
      onRefreshRegistrations?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveFulfillment = async (reg: RegistrationRecord) => {
    const draft = fulfillmentDrafts[reg.id] ?? {
      status: (reg.fulfillment_status ?? "none") as FulfillmentStatus,
      courier: reg.courier ?? "",
      tracking: reg.tracking_number ?? ""
    };
    setBusyId(reg.id);
    setError("");
    try {
      const res = await fetch("/api/virtual/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          action: "update_fulfillment",
          registrationId: reg.id,
          fulfillmentStatus: draft.status,
          courier: draft.courier,
          trackingNumber: draft.tracking
        })
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not save fulfillment update.");
      }
      showToast(`Fulfillment updated for ${reg.full_name}.`);
      onRefreshRegistrations?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusyId(null);
    }
  };

  const filteredLogs = logs.filter((l) =>
    logFilter === "all" ? true : l.status === logFilter
  );

  const physicalOrders = registrations.filter(
    (r) => r.status === "approved" && r.reward_tier !== "digital_free"
  );

  return (
    <div className="space-y-6">
      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-2xl text-slate-900">
            Virtual Run Management
          </h3>
          <p className="text-xs text-slate-500">
            Verify private run proof screenshots, track medal upgrades &amp; fulfillment, and export supplier/courier sheets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/r/${event.slug}/leaderboard`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-paper-200 hover:bg-paper-100 text-xs font-bold text-slate-800"
          >
            <Trophy className="w-3.5 h-3.5 text-track-700" />
            Public Leaderboard
            <ExternalLink className="w-3 h-3" />
          </Link>
          <button
            type="button"
            onClick={() => {
              loadData();
              onRefreshRegistrations?.();
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-paper-200 hover:bg-paper-100 text-xs font-bold text-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* 7 Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="rounded-2xl bg-white border border-paper-200 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Registered</p>
          <p className="font-display font-extrabold text-2xl text-slate-900 tabular-nums mt-0.5">
            {kpis.totalRegistered}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Medal Waitlist</p>
          <p className="font-display font-extrabold text-2xl text-indigo-700 tabular-nums mt-0.5">
            {kpis.waitlistCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Verified Finishers</p>
          <p className="font-display font-extrabold text-2xl text-emerald-700 tabular-nums mt-0.5">
            {kpis.verifiedFinishers}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Paid Upgrades</p>
          <p className="font-display font-extrabold text-2xl text-abyss tabular-nums mt-0.5">
            {kpis.paidUpgrades}
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
          <p className="text-[11px] font-semibold text-emerald-800">Total Collected</p>
          <p className="font-display font-extrabold text-2xl text-emerald-700 tabular-nums mt-0.5">
            {formatPhp(kpis.totalCollected)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Verified KM</p>
          <p className="font-display font-extrabold text-2xl text-track-700 tabular-nums mt-0.5">
            {kpis.totalVerifiedKm.toFixed(1)}
          </p>
        </div>
        <button
          type="button"
          onClick={handleJumpToProofQueue}
          className="rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 hover:border-amber-300 p-3.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-amber-400/60"
        >
          <p className="text-[11px] font-semibold text-amber-800 flex items-center justify-between gap-1">
            <span>Pending Proof Logs</span>
            <ArrowDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          </p>
          <p className="font-display font-extrabold text-2xl text-amber-700 tabular-nums mt-0.5">
            {kpis.pendingProofLogs}
          </p>
          <p className="text-[10px] font-bold text-amber-700/80 mt-0.5">
            Tap to review queue
          </p>
        </button>
      </div>

      {/* Two Clean CSV Exports */}
      <div className="rounded-2xl bg-white border border-paper-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900">
            Supplier &amp; Courier CSV Exports
          </p>
          <p className="text-xs text-slate-500">
            Export category/tier counts, shirt size matrix, engraving names, or J&amp;T waybill rows.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `${event.slug}-standings-${formatPhtFileStamp()}.csv`,
                buildClubStandingsCsv(registrations)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-track-700 hover:bg-track-800 text-white text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Export Standings CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `${event.slug}-run-logs-${formatPhtFileStamp()}.csv`,
                buildRunLogsAuditCsv(logs, registrations)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-track-50 hover:bg-track-100 border border-track-200 text-track-900 text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Export Run Logs CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `${event.slug}-supplier-order-summary.csv`,
                buildSupplierOrderCsv(event, registrations)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Supplier Order Summary CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `${event.slug}-courier-waybill.csv`,
                buildCourierWaybillCsv(registrations)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-900 text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Courier / J&amp;T Waybill CSV
          </button>
        </div>
      </div>

      {/* Custom E-Certificate Template Editor */}
      <CertificateTemplateEditor event={event} />

      <EbibTemplateEditor event={event} />

      <OrganizerSpotlightQueue eventId={event.id} />

      {/* Run-Proof Review Queue */}
      <div
        id="run-proof-review-queue"
        className="rounded-2xl bg-white border border-paper-200 overflow-hidden scroll-mt-20"
      >
        <div className="px-5 py-4 border-b border-paper-200 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display font-bold text-xl text-slate-900">
            Run-Proof Review Queue
          </h4>
          <div className="flex gap-1.5 text-xs font-bold">
            {(["pending", "approved", "rejected", "all"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setLogFilter(f)}
                className={`px-2.5 py-1 rounded-lg capitalize ${
                  logFilter === f
                    ? "bg-abyss text-white"
                    : "bg-paper-100 text-slate-700 hover:bg-paper-200"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading proof logs...</p>
        ) : filteredLogs.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No {logFilter === "all" ? "" : logFilter} run logs found.
          </p>
        ) : (
          <div className="divide-y divide-paper-100">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">
                      {log.runner_name}
                    </span>
                    <span className="text-xs font-mono text-slate-500">
                      {log.registration_code}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      {log.category_name}
                    </span>
                    {log.flag_fast_pace && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold uppercase">
                        <AlertTriangle className="w-3 h-3" />
                        Fast Pace (&lt;2:30/km)
                      </span>
                    )}
                    {log.flag_duplicate && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                        <AlertTriangle className="w-3 h-3" />
                        Duplicate
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 tabular-nums">
                    {log.run_date} · <strong>{Number(log.distance_km).toFixed(2)} km</strong> ·{" "}
                    {formatSecondsToHms(log.elapsed_seconds)} ({formatPace(Number(log.pace_seconds_per_km))}) ·{" "}
                    {log.source_app}
                    {log.is_treadmill ? " · Treadmill" : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectLog(log);
                      setRejectReason(log.rejection_reason ?? "");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-slate-900 text-xs font-bold"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Inspect Proof
                  </button>
                  {log.status === "pending" && (
                    <button
                      type="button"
                      disabled={busyId === log.id}
                      onClick={() => handleReviewLog(log, "approved")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Fulfillment Tracker */}
      <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-paper-200 flex items-center gap-2">
          <Package className="w-5 h-5 text-track-700" />
          <h4 className="font-display font-bold text-xl text-slate-900">
            Physical Kit Fulfillment Tracker ({physicalOrders.length})
          </h4>
        </div>
        {physicalOrders.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No paid physical medal/kit orders yet.
          </p>
        ) : (
          <div className="divide-y divide-paper-100">
            {physicalOrders.map((reg) => {
              const draft = fulfillmentDrafts[reg.id] ?? {
                status: (reg.fulfillment_status ?? "none") as FulfillmentStatus,
                courier: reg.courier ?? "",
                tracking: reg.tracking_number ?? ""
              };
              return (
                <div
                  key={reg.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="text-xs space-y-0.5 min-w-0">
                    <p className="font-bold text-sm text-slate-900">
                      {reg.full_name}{" "}
                      <span className="font-mono text-xs text-slate-500">
                        {reg.registration_code}
                      </span>
                    </p>
                    <p className="text-slate-600">
                      Tier: <strong>{formatRewardTierLabel(reg.reward_tier)}</strong>
                      {reg.finisher_shirt_size
                        ? ` · Shirt Size: ${reg.finisher_shirt_size}`
                        : ""}{" "}
                      · Region: <strong>{extractShippingRegion(reg)}</strong>
                      {reg.engraving_name ? ` · Engraving: "${reg.engraving_name}"` : ""}
                    </p>
                    {(reg.gcash_ref_no || (reg.total_fee_php ?? 0) > 0) && (
                      <p className="text-slate-700 tabular-nums">
                        GCash Ref #:{" "}
                        <strong className="font-mono">
                          {reg.gcash_ref_no || "—"}
                        </strong>
                        {(reg.total_fee_php ?? 0) > 0
                          ? ` · ${formatPhp(reg.total_fee_php)}`
                          : ""}
                      </p>
                    )}
                    {reg.shipped_at && (
                      <p className="text-emerald-700">
                        Shipped {formatTimestamp(reg.shipped_at)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {reg.receipt_url && (
                      <button
                        type="button"
                        onClick={() => setInspectReceiptReg(reg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-xs font-bold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect Receipt
                      </button>
                    )}
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setFulfillmentDrafts((prev) => ({
                          ...prev,
                          [reg.id]: {
                            ...draft,
                            status: e.target.value as FulfillmentStatus
                          }
                        }))
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      {FULFILLMENT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {FULFILLMENT_STATUS_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Courier (e.g. J&T)"
                      value={draft.courier}
                      onChange={(e) =>
                        setFulfillmentDrafts((prev) => ({
                          ...prev,
                          [reg.id]: { ...draft, courier: e.target.value }
                        }))
                      }
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Tracking #"
                      value={draft.tracking}
                      onChange={(e) =>
                        setFulfillmentDrafts((prev) => ({
                          ...prev,
                          [reg.id]: { ...draft, tracking: e.target.value }
                        }))
                      }
                      className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={busyId === reg.id}
                      onClick={() => handleSaveFulfillment(reg)}
                      className="px-3 py-1.5 rounded-lg bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Private Signed-URL Proof Inspection Modal */}
      {inspectLog && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto grid grid-cols-1 md:grid-cols-2 shadow-2xl">
            <div
              className={`p-4 flex flex-col items-center justify-center gap-2 min-w-0 min-h-[280px] transition-colors ${
                proofBgDark ? "bg-slate-900" : "bg-paper-100"
              }`}
            >
              <SignedPrivateImage
                bucket="virtual-proofs"
                urlOrPath={inspectLog.proof_path}
                alt={`Run proof for ${inspectLog.runner_name}`}
                imgClassName={`max-h-[420px] w-auto object-contain rounded-lg border ${
                  proofBgDark ? "border-white/15" : "border-paper-200"
                }`}
                asLink
              />
              <button
                type="button"
                onClick={() => setProofBgDark((prev) => !prev)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                  proofBgDark
                    ? "border-white/20 text-slate-200 hover:bg-white/10"
                    : "border-slate-300 text-slate-600 hover:bg-white"
                }`}
              >
                {proofBgDark ? "Switch to light bg" : "Switch to dark bg"}
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {inspectLog.registration_code}
                  </p>
                  <h4 className="font-display font-bold text-2xl text-slate-900">
                    {inspectLog.runner_name}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectLog(null)}
                  className="p-1.5 rounded-lg hover:bg-paper-100"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="text-sm space-y-1 text-slate-700 tabular-nums">
                <p>
                  Date: <strong>{inspectLog.run_date}</strong>
                </p>
                <p>
                  Distance: <strong>{Number(inspectLog.distance_km).toFixed(2)} km</strong>
                </p>
                <p>
                  Time: <strong>{formatSecondsToHms(inspectLog.elapsed_seconds)}</strong> (
                  {formatPace(Number(inspectLog.pace_seconds_per_km))})
                </p>
                <p>
                  App: <strong>{inspectLog.source_app}</strong>
                  {inspectLog.is_treadmill ? " (Treadmill)" : ""}
                </p>
                {inspectLog.activity_url && (
                  <a
                    href={inspectLog.activity_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-track-700 font-semibold hover:underline"
                  >
                    Open Activity Link
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {(inspectLog.flag_fast_pace || inspectLog.flag_duplicate) && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-1">
                  {inspectLog.flag_fast_pace && (
                    <p className="font-bold">
                      Flag: Average pace faster than 2:30/km (verify not bike/GPS glitch).
                    </p>
                  )}
                  {inspectLog.flag_duplicate && (
                    <p className="font-bold">
                      Flag: Possible duplicate submission (same date, distance &amp; time).
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rejection Reason (optional — internal audit record only)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    "Duplicate activity",
                    "Outside event window",
                    "Missing date/time",
                    "Unverified entry"
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRejectReason(preset)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                        rejectReason === preset
                          ? "bg-rose-50 border-rose-300 text-rose-800"
                          : "bg-paper-50 border-paper-200 text-slate-600 hover:bg-paper-100"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Date not visible on screenshot"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                {inspectLog.reviewed_at && (
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Last reviewed: {formatTimestamp(inspectLog.reviewed_at)}
                    {inspectLog.status === "rejected" ? " · Status kept as Rejected (audit log)." : ""}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={busyId === inspectLog.id}
                  onClick={() => handleReviewLog(inspectLog, "approved")}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busyId === inspectLog.id}
                  onClick={() => handleReviewLog(inspectLog, "rejected")}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Private Signed-URL Upgrade Receipt Inspection Modal */}
      {inspectReceiptReg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto grid grid-cols-1 md:grid-cols-2 shadow-2xl">
            <div className="bg-paper-100 p-4 flex items-center justify-center min-w-0 min-h-[280px]">
              <SignedPrivateImage
                bucket="race-receipts"
                urlOrPath={inspectReceiptReg.receipt_url}
                alt={`GCash upgrade receipt for ${inspectReceiptReg.full_name}`}
                imgClassName="max-h-[420px] w-auto object-contain rounded-lg border border-paper-200"
                asLink
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display font-bold text-xl text-slate-900">
                    {inspectReceiptReg.full_name}
                  </h4>
                  <p className="text-xs font-mono text-slate-500">
                    {inspectReceiptReg.registration_code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectReceiptReg(null)}
                  className="p-1.5 rounded-lg hover:bg-paper-100 text-slate-600"
                  aria-label="Close receipt modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-xl bg-paper-50 border border-paper-200 p-3 text-xs space-y-1.5 tabular-nums">
                <p>
                  <strong>Tier:</strong>{" "}
                  {inspectReceiptReg.reward_tier === "medal_shirt"
                    ? "Medal + Finisher Shirt"
                    : "Medal Only"}
                </p>
                <p>
                  <strong>Expected Total:</strong>{" "}
                  {formatPhp(inspectReceiptReg.total_fee_php)}
                </p>
                <p>
                  <strong>GCash Ref #:</strong>{" "}
                  <span className="font-mono font-bold">
                    {inspectReceiptReg.gcash_ref_no || "—"}
                  </span>
                </p>
                <p>
                  <strong>Region:</strong>{" "}
                  {extractShippingRegion(inspectReceiptReg)}
                </p>
                <p>
                  <strong>Current Status:</strong>{" "}
                  {
                    FULFILLMENT_STATUS_LABELS[
                      (inspectReceiptReg.fulfillment_status ??
                        "none") as FulfillmentStatus
                    ]
                  }
                </p>
              </div>

              <p className="text-[11px] text-slate-500">
                Receipt is loaded via a short-lived signed URL from the private{" "}
                <span className="font-mono">race-receipts</span> bucket.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInspectReceiptReg(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll to top"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold shadow-lg border border-cyan-300/30 transition-all"
        >
          <ArrowUp className="w-4 h-4 text-cyan-300" />
          Top
        </button>
      )}
    </div>
  );
}
