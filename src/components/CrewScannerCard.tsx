"use client";

import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  QrCode,
  RefreshCw,
  Trash2
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { EventWithConfig, RegistrationRecord } from "@/lib/types";

interface CrewScannerCardProps {
  event: EventWithConfig;
  registrations: RegistrationRecord[];
}

export function CrewScannerCard({
  event,
  registrations
}: CrewScannerCardProps) {
  const [pinCode, setPinCode] = useState("");
  const [draftPin, setDraftPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loadingPin, setLoadingPin] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const liveProgress = useMemo(() => {
    const approvedRows = registrations.filter((r) => r.status === "approved");
    const claimed = approvedRows.filter((r) => r.kit_claimed).length;
    const total = approvedRows.length;
    const pct = total > 0 ? Math.round((claimed / total) * 100) : 0;

    const byShirt = event.shirt_sizes.map((s) => {
      const matching = approvedRows.filter((r) => r.shirt_size_id === s.id);
      return {
        code: s.size_code,
        approved: matching.length,
        claimed: matching.filter((r) => r.kit_claimed).length
      };
    });

    return { total, claimed, pct, byShirt };
  }, [registrations, event.shirt_sizes]);

  const loadPin = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    setLoadingPin(true);
    try {
      const res = await fetch(
        `/api/organizer/crew-pin?eventId=${encodeURIComponent(event.id)}`
      );
      const json = (await res.json().catch(() => ({}))) as {
        pinCode?: string;
        error?: string;
      };
      if (res.ok) {
        const fetched = json.pinCode ?? "";
        setPinCode(fetched);
        setDraftPin(fetched);
      }
    } catch {
      // Ignore silent load error (e.g. before migration 0013 is run)
    } finally {
      setLoadingPin(false);
    }
  }, [event.id]);

  useEffect(() => {
    setMessage("");
    setError("");
    loadPin();
  }, [loadPin]);

  const updatePin = async (
    action: "set" | "generate" | "clear",
    customPin?: string
  ) => {
    if (!isSupabaseConfigured()) {
      setError("Crew PIN requires live Supabase configuration.");
      return;
    }
    setSavingPin(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/organizer/crew-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          action,
          pinCode: customPin
        })
      });
      const json = (await res.json().catch(() => ({}))) as {
        pinCode?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Could not update Crew PIN.");
      }
      const next = json.pinCode ?? "";
      setPinCode(next);
      setDraftPin(next);
      if (action === "clear") {
        setMessage("Crew PIN cleared. Volunteers can no longer sign in.");
      } else {
        setShowPin(true);
        setMessage("Crew PIN saved. Share the link and PIN with your booth crew.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update Crew PIN."
      );
    } finally {
      setSavingPin(false);
    }
  };

  const copyScanLink = async () => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://reg.genxrunning.com";
    const url = `${origin}/scan?event=${encodeURIComponent(event.slug)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setError(`Copy manually: ${url}`);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <QrCode className="w-5 h-5 text-track-700 mt-0.5 shrink-0" />
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Race-Day QR Kit Scanner &amp; Live Progress
            </h3>
            <p className="text-xs text-slate-500">
              Share the dedicated <strong>/scan</strong> link and Crew PIN with
              booth volunteers. They can only look up runners and mark kits
              claimed (no access to GCash receipts or settings).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyScanLink}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
          >
            {copiedLink ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedLink ? "Scan link copied" : "Copy Crew Scan Link"}
          </button>
          <Link
            href={`/scan?event=${encodeURIComponent(event.slug)}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-bold transition-colors duration-150"
          >
            Open /scan
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Live Kit-Claiming Progress */}
      <div className="rounded-xl bg-paper-50 border border-paper-200 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-800">
            Kits Claimed (Approved Runners)
          </span>
          <span className="font-bold text-slate-900 tabular-nums">
            {liveProgress.claimed} / {liveProgress.total} ({liveProgress.pct}%)
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-paper-200 overflow-hidden">
          <div
            className="h-full bg-track-600 transition-transform duration-200 origin-left"
            style={{
              transform: `scaleX(${Math.min(1, liveProgress.pct / 100)})`
            }}
          />
        </div>
        {liveProgress.byShirt.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {liveProgress.byShirt.map((s) => (
              <span
                key={s.code}
                className="px-2.5 py-1 rounded-lg bg-white border border-paper-200 text-xs font-semibold text-slate-700 tabular-nums"
              >
                {s.code}: {s.claimed}/{s.approved}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Crew PIN Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 shrink-0">
          <KeyRound className="w-4 h-4 text-track-700" />
          Crew PIN (4-6 digits):
        </div>
        <div className="flex items-center gap-2 flex-1 max-w-xs">
          <input
            type={showPin ? "text" : "password"}
            inputMode="numeric"
            maxLength={6}
            value={draftPin}
            onChange={(e) =>
              setDraftPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            placeholder={loadingPin ? "Loading..." : "Set 4-6 digit PIN"}
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest tabular-nums"
          />
          <button
            type="button"
            onClick={() => setShowPin((v) => !v)}
            aria-label={showPin ? "Hide PIN" : "Show PIN"}
            className="p-2 rounded-lg bg-paper-100 hover:bg-paper-200 text-slate-700"
          >
            {showPin ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingPin || draftPin.length < 4}
            onClick={() => updatePin("set", draftPin)}
            className="px-3.5 py-2 rounded-lg bg-abyss hover:bg-petroleum-900 text-white text-xs font-bold transition-colors duration-150 disabled:opacity-50"
          >
            {savingPin ? "Saving..." : "Save PIN"}
          </button>
          <button
            type="button"
            disabled={savingPin}
            onClick={() => updatePin("generate")}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Random PIN
          </button>
          {pinCode && (
            <button
              type="button"
              disabled={savingPin}
              onClick={() => updatePin("clear")}
              aria-label="Clear Crew PIN"
              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors duration-150 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {message && (
        <p className="text-xs font-medium text-emerald-700">{message}</p>
      )}
      {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
    </div>
  );
}
