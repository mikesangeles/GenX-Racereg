"use client";

import {
  CheckCircle2,
  ChevronDown,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { formatTimestamp } from "@/lib/format";

interface SpotlightAdminItem {
  id: string;
  card_type: "sendoff" | "checkin";
  status: "pending" | "featured" | "revoked";
  display_name: string;
  category_name: string;
  bib_number: string | null;
  social_handle: string | null;
  consent_version: string;
  consent_given_at: string;
  featured_at: string | null;
  revoked_at: string | null;
  has_image: boolean;
  signed_url: string | null;
}

interface OrganizerSpotlightQueueProps {
  eventId: string;
}

export function OrganizerSpotlightQueue({
  eventId
}: OrganizerSpotlightQueueProps) {
  const [items, setItems] = useState<SpotlightAdminItem[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<"pending" | "featured" | "revoked">("pending");
  const [typeFilter, setTypeFilter] = useState<"all" | "sendoff" | "checkin">("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/virtual/spotlight/admin?eventId=${encodeURIComponent(eventId)}`,
        { cache: "no-store" }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        pendingCount?: number;
        submissions?: SpotlightAdminItem[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not load Spotlight Queue.");
      }
      setItems(json.submissions ?? []);
      setPendingCount(json.pendingCount ?? 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load Spotlight Queue."
      );
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleAction = async (
    item: SpotlightAdminItem,
    action: "mark_featured" | "revoke"
  ) => {
    const confirmMsg =
      action === "mark_featured"
        ? `Mark ${item.display_name}'s card as Featured?\n\nThis deletes the stored image from private storage to keep usage minimal while keeping the RA 10173 consent audit row.`
        : `Revoke consent and permanently delete ${item.display_name}'s stored spotlight card?`;
    if (typeof window !== "undefined" && !window.confirm(confirmMsg)) {
      return;
    }

    setBusyId(item.id);
    setError("");
    try {
      const res = await fetch("/api/virtual/spotlight/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, submissionId: item.id, action })
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Action failed.");
      }
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex items-center gap-2 text-left min-w-0 group focus:outline-none"
        >
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <h4 className="font-display font-bold text-base text-slate-900 group-hover:text-track-700 transition-colors">
            Spotlight Queue
          </h4>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums shrink-0 ${
              pendingCount > 0
                ? "bg-amber-100 text-amber-800 border border-amber-200"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {pendingCount} pending
          </span>
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-500 group-hover:text-slate-800 ml-1 shrink-0">
            {isOpen ? "Hide" : "Show"}
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </span>
        </button>
        <button
          type="button"
          onClick={loadQueue}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-paper-50 text-xs font-bold text-slate-700 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {isOpen && (
      <>
      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        Private <span className="font-mono">spotlight-cards</span> bucket · short-lived signed URLs · marking Featured deletes the stored image and preserves the consent audit row.
      </p>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}

      {items.length > 0 && (() => {
        const statusCounts = {
          pending: items.filter((i) => i.status === "pending").length,
          featured: items.filter((i) => i.status === "featured").length,
          revoked: items.filter((i) => i.status === "revoked").length
        };
        const statusItems = items.filter((i) => i.status === statusFilter);
        return (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by status">
              {(
                [
                  { id: "pending", label: "Pending", count: statusCounts.pending },
                  { id: "featured", label: "Featured", count: statusCounts.featured },
                  { id: "revoked", label: "Revoked", count: statusCounts.revoked }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-extrabold border transition-colors tabular-nums ${
                    statusFilter === tab.id
                      ? tab.id === "pending"
                        ? "bg-amber-600 text-white border-amber-600"
                        : tab.id === "featured"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-700 text-white border-slate-700"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5" aria-label="Filter by card type">
              {(
                [
                  { id: "all", label: "All", count: statusItems.length },
                  {
                    id: "sendoff",
                    label: "I'm Running",
                    count: statusItems.filter((i) => i.card_type !== "checkin").length
                  },
                  {
                    id: "checkin",
                    label: "Progress Photo",
                    count: statusItems.filter((i) => i.card_type === "checkin").length
                  }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border transition-colors tabular-nums ${
                    typeFilter === tab.id
                      ? "bg-abyss text-track-300 border-abyss"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {(() => {
        const filteredItems = items.filter((item) => {
          if (item.status !== statusFilter) return false;
          if (typeFilter === "checkin") return item.card_type === "checkin";
          if (typeFilter === "sendoff") return item.card_type !== "checkin";
          return true;
        });
        if (filteredItems.length === 0 && !loading) {
          const statusLabel =
            statusFilter === "pending"
              ? "pending"
              : statusFilter === "featured"
                ? "featured"
                : "revoked";
          return (
            <p className="text-xs text-slate-500 py-2">
              {typeFilter === "all"
                ? `No ${statusLabel} spotlight cards.`
                : typeFilter === "checkin"
                  ? `No ${statusLabel} progress photos.`
                  : `No ${statusLabel} "I'm Running!" cards.`}
            </p>
          );
        }
        return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-paper-200 bg-paper-50 p-3 flex gap-3 items-start"
            >
              {item.signed_url ? (
                <a
                  href={item.signed_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-20 h-20 rounded-lg overflow-hidden border border-slate-200 bg-abyss shrink-0"
                  title="Open full-size card"
                >
                  <img
                    src={item.signed_url}
                    alt={`${item.display_name} spotlight card`}
                    className="w-full h-full object-cover"
                  />
                </a>
              ) : (
                <div className="w-20 h-20 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-[10px] font-semibold text-slate-400 text-center px-1 shrink-0">
                  {item.status === "featured"
                    ? "Image cleared"
                    : "Deleted"}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-sm text-slate-900 truncate">
                    {item.display_name}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                      item.card_type === "checkin"
                        ? "bg-cyan-100 text-cyan-800"
                        : "bg-indigo-100 text-indigo-800"
                    }`}
                  >
                    {item.card_type === "checkin"
                      ? "Progress Photo"
                      : "I'm Running"}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                      item.status === "pending"
                        ? "bg-amber-100 text-amber-800"
                        : item.status === "featured"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <p className="text-[11px] text-slate-600">
                  {item.category_name}
                  {item.bib_number ? ` · Bib #${item.bib_number}` : ""}
                  {item.social_handle ? ` · ${item.social_handle}` : ""}
                </p>

                <p className="text-[10px] text-slate-500 tabular-nums">
                  Consent ({item.consent_version}):{" "}
                  {formatTimestamp(item.consent_given_at)}
                </p>

                {item.status === "featured" && item.featured_at && (
                  <p className="text-[10px] text-emerald-700 font-semibold tabular-nums">
                    Featured: {formatTimestamp(item.featured_at)}
                  </p>
                )}

                {item.status === "revoked" && item.revoked_at && (
                  <p className="text-[10px] text-slate-600 font-semibold tabular-nums">
                    Revoked: {formatTimestamp(item.revoked_at)}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {item.signed_url && (
                    <a
                      href={item.signed_url}
                      download={`spotlight-${item.id}.webp`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-[11px] font-bold text-slate-800"
                    >
                      <Download className="w-3 h-3" />
                      Download
                    </a>
                  )}
                  {item.status === "pending" && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleAction(item, "mark_featured")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Mark Featured
                    </button>
                  )}
                  {item.status !== "revoked" && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleAction(item, "revoke")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-bold disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      Revoke / Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        );
      })()}
      </>
      )}
    </div>
  );
}
