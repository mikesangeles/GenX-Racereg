"use client";

import {
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  LogOut,
  PackageCheck,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Timer
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { QrScanner } from "@/components/QrScanner";
import { formatEventDate, formatTimestamp } from "@/lib/format";
import { formatFinishSeconds } from "@/lib/results";

interface ShirtStat {
  code: string;
  label: string;
  approved: number;
  claimed: number;
}

interface CrewStats {
  approved: number;
  claimed: number;
  byShirtSize: ShirtStat[];
}

interface CrewEventInfo {
  id: string;
  slug: string;
  title: string;
  event_date: string;
  venue: string;
  city: string;
  singlet_enabled?: boolean;
  finisher_shirt_enabled?: boolean;
}

interface CategoryTimer {
  category_id: string;
  name: string;
  distance_label: string;
  is_running: boolean;
  gun_started_at: string | null;
  accumulated_seconds: number;
}

interface SafeRunner {
  id: string;
  full_name: string;
  registration_code: string;
  bib_number: string | null;
  category_name: string;
  shirt_size_code: string;
  finisher_shirt_size?: string;
  status: string;
  kit_claimed: boolean;
  kit_claimed_at: string | null;
}

interface RecordedFinisher {
  bib: string;
  runner_name: string;
  category: string;
  finish_time: string;
  overall_rank: number;
  category_rank: number;
  alreadyRecorded?: boolean;
}

const SESSION_KEY = "genx-racereg-crew-session";

function calcTimerDisplay(t: CategoryTimer, serverNowMs: number): number {
  const base = Math.max(0, Number(t.accumulated_seconds) || 0);
  if (t.is_running && t.gun_started_at) {
    const startMs = Date.parse(t.gun_started_at);
    if (Number.isFinite(startMs)) {
      return Math.max(
        0,
        Math.floor(base + Math.max(0, (serverNowMs - startMs) / 1000))
      );
    }
  }
  return Math.max(0, Math.floor(base));
}

export function CrewScannerClient() {
  const searchParams = useSearchParams();
  const initialSlug = (searchParams.get("event") ?? "").trim().toLowerCase();

  const [eventSlug, setEventSlug] = useState(initialSlug);
  const [pin, setPin] = useState("");
  const [activeEvent, setActiveEvent] = useState<CrewEventInfo | null>(null);
  const [stats, setStats] = useState<CrewStats | null>(null);
  const [mode, setMode] = useState<"claim" | "timer">("claim");
  const [matches, setMatches] = useState<SafeRunner[]>([]);
  const [busy, setBusy] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Server-synced per-category timers
  const [timers, setTimers] = useState<CategoryTimer[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());
  const [timerBusyId, setTimerBusyId] = useState<string | null>(null);
  const [confirmStartTimer, setConfirmStartTimer] =
    useState<CategoryTimer | null>(null);
  const [syncingTimers, setSyncingTimers] = useState(false);
  const [recentFinishers, setRecentFinishers] = useState<RecordedFinisher[]>([]);

  const applyServerTimers = useCallback(
    (nextTimers?: CategoryTimer[], serverNow?: string) => {
      if (Array.isArray(nextTimers)) {
        setTimers(nextTimers);
      }
      if (serverNow) {
        const parsed = Date.parse(serverNow);
        if (Number.isFinite(parsed)) {
          setClockOffsetMs(parsed - Date.now());
        }
      }
    },
    []
  );

  // Local display tick (uses server clock offset so every phone matches)
  useEffect(() => {
    const hasRunning = timers.some((t) => t.is_running);
    if (mode !== "timer" || !hasRunning) return;
    const id = window.setInterval(() => setTickNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [mode, timers]);

  const syncTimersFromServer = useCallback(
    async (quiet = false) => {
      if (!activeEvent || !pin) return;
      if (!quiet) setSyncingTimers(true);
      try {
        const res = await fetch("/api/crew/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventSlug: activeEvent.slug,
            pin,
            action: "get_timers"
          })
        });
        const json = (await res.json().catch(() => ({}))) as {
          timers?: CategoryTimer[];
          serverNow?: string;
        };
        if (res.ok) {
          applyServerTimers(json.timers, json.serverNow);
        }
      } catch {
        // ignore transient poll failures
      } finally {
        if (!quiet) setSyncingTimers(false);
      }
    },
    [activeEvent, pin, applyServerTimers]
  );

  // Auto-sync timers every 15 seconds while in Finish-Line Timer mode
  useEffect(() => {
    if (mode !== "timer" || !activeEvent) return;
    syncTimersFromServer(true);
    const id = window.setInterval(() => syncTimersFromServer(true), 15000);
    return () => window.clearInterval(id);
  }, [mode, activeEvent, syncTimersFromServer]);

  const handleTimerControl = async (
    category: CategoryTimer,
    timerAction: "start" | "pause" | "reset"
  ) => {
    if (!activeEvent) return;
    if (
      timerAction === "reset" &&
      !window.confirm(
        `Reset the ${category.distance_label || category.name} timer for ALL crew phones?`
      )
    ) {
      return;
    }
    setTimerBusyId(category.category_id);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/crew/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventSlug: activeEvent.slug,
          pin,
          action: "timer_control",
          categoryId: category.category_id,
          timerAction
        })
      });
      const json = (await res.json().catch(() => ({}))) as {
        timers?: CategoryTimer[];
        serverNow?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Could not update timer.");
      }
      applyServerTimers(json.timers, json.serverNow);
      setTickNowMs(Date.now());
      const label = category.distance_label || category.name;
      setNotice(
        timerAction === "start"
          ? `${label} gun started and synced to all crew phones.`
          : timerAction === "pause"
            ? `${label} timer paused for all crew phones.`
            : `${label} timer reset to 00:00:00.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update timer.");
    } finally {
      setTimerBusyId(null);
    }
  };

  const authenticate = useCallback(
    async (slugVal: string, pinVal: string) => {
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await fetch("/api/crew/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventSlug: slugVal, pin: pinVal })
        });
        const json = (await res.json().catch(() => ({}))) as {
          event?: CrewEventInfo;
          stats?: CrewStats;
          timers?: CategoryTimer[];
          serverNow?: string;
          error?: string;
        };
        if (!res.ok || !json.event || !json.stats) {
          throw new Error(json.error || "Invalid event slug or Crew PIN.");
        }
        setActiveEvent(json.event);
        setStats(json.stats);
        applyServerTimers(json.timers, json.serverNow);
        setEventSlug(json.event.slug);
        setPin(pinVal);
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem(
            SESSION_KEY,
            JSON.stringify({ eventSlug: json.event.slug, pin: pinVal })
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not sign in.");
        if (typeof window !== "undefined") {
          window.sessionStorage.removeItem(SESSION_KEY);
        }
      } finally {
        setBusy(false);
      }
    },
    [applyServerTimers]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.sessionStorage.getItem(SESSION_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as { eventSlug?: string; pin?: string };
      if (
        parsed.eventSlug &&
        parsed.pin &&
        (!initialSlug || parsed.eventSlug === initialSlug)
      ) {
        authenticate(parsed.eventSlug, parsed.pin);
      }
    } catch {
      // ignore corrupted sessionStorage
    }
  }, [authenticate, initialSlug]);

  const handleRecordFinish = useCallback(
    async (query: string) => {
      if (!activeEvent || !query.trim()) return;
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await fetch("/api/crew/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventSlug: activeEvent.slug,
            pin,
            action: "record_finish",
            query: query.trim()
          })
        });
        const json = (await res.json().catch(() => ({}))) as {
          finisher?: RecordedFinisher;
          alreadyRecorded?: boolean;
          error?: string;
        };
        if (!res.ok || !json.finisher) {
          throw new Error(json.error || "Could not record finish time.");
        }
        const entry: RecordedFinisher = {
          ...json.finisher,
          alreadyRecorded: json.alreadyRecorded
        };
        setRecentFinishers((prev) => [
          entry,
          ...prev.filter((f) => f.bib !== entry.bib)
        ]);
        setNotice(
          json.alreadyRecorded
            ? `${entry.runner_name} already finished at ${entry.finish_time} (#${entry.overall_rank}).`
            : `Recorded: ${entry.runner_name} (${entry.category}) — ${entry.finish_time} (#${entry.overall_rank} overall)!`
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not record finish time."
        );
      } finally {
        setBusy(false);
      }
    },
    [activeEvent, pin]
  );

  const handleLookup = useCallback(
    async (query: string) => {
      if (!activeEvent || !query.trim()) return;
      if (mode === "timer") {
        await handleRecordFinish(query);
        return;
      }
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await fetch("/api/crew/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventSlug: activeEvent.slug,
            pin,
            action: "lookup",
            query: query.trim()
          })
        });
        const json = (await res.json().catch(() => ({}))) as {
          matches?: SafeRunner[];
          stats?: CrewStats;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Lookup failed.");
        }
        const list = json.matches ?? [];
        setMatches(list);
        if (json.stats) setStats(json.stats);
        if (list.length === 0) {
          setNotice(`No runner found matching "${query.trim()}".`);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Lookup failed.");
      } finally {
        setBusy(false);
      }
    },
    [activeEvent, pin, mode, handleRecordFinish]
  );

  const handleClaim = async (runner: SafeRunner) => {
    if (!activeEvent) return;
    setClaimingId(runner.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/crew/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventSlug: activeEvent.slug,
          pin,
          action: "claim",
          registrationId: runner.id
        })
      });
      const json = (await res.json().catch(() => ({}))) as {
        runner?: SafeRunner;
        stats?: CrewStats;
        alreadyClaimed?: boolean;
        error?: string;
      };
      if (!res.ok || !json.runner) {
        throw new Error(json.error || "Could not mark kit claimed.");
      }
      setMatches((prev) =>
        prev.map((m) => (m.id === json.runner!.id ? json.runner! : m))
      );
      if (json.stats) setStats(json.stats);
      setNotice(
        json.alreadyClaimed
          ? `${json.runner.full_name}'s kit was already claimed.`
          : `Kit released to ${json.runner.full_name} (${json.runner.shirt_size_code}).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not mark kit claimed."
      );
    } finally {
      setClaimingId(null);
    }
  };

  const lockScanner = () => {
    setActiveEvent(null);
    setStats(null);
    setTimers([]);
    setMatches([]);
    setPin("");
    setNotice("");
    setError("");
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SESSION_KEY);
    }
  };

  if (!activeEvent) {
    return (
      <main className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <div className="rounded-2xl bg-white border border-paper-200 p-6 space-y-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-abyss text-track-300 flex items-center justify-center shrink-0">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display font-bold text-2xl text-slate-900">
                Crew Scanner &amp; Timer
              </h1>
              <p className="text-xs text-slate-500">
                Enter your event code and race-day Crew PIN.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              authenticate(eventSlug, pin);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Event Slug
              </label>
              <input
                type="text"
                required
                value={eventSlug}
                onChange={(e) => setEventSlug(e.target.value)}
                placeholder="e.g. tagaytay-ridge-sunrise-run"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Crew PIN
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={pin}
                  onChange={(e) =>
                    setPin(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
                  }
                  placeholder="4-6 digit PIN"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tracking-widest tabular-nums"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-800">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !eventSlug.trim() || pin.length < 4}
              className="w-full py-3 rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-bold text-sm transition-colors duration-150 disabled:opacity-50"
            >
              {busy ? "Checking PIN..." : "Open Scanner"}
            </button>
          </form>

          <p className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-center text-[11px] text-sky-900 leading-snug">
            <strong>Tip:</strong> Open this link in <strong>Chrome</strong> or{" "}
            <strong>Safari</strong> (not Messenger/Viber in-app browser) so the
            camera scanner works smoothly. Internet connection required.
          </p>

          <p className="text-center text-xs text-slate-500">
            Organizer?{" "}
            <Link
              href="/admin"
              className="font-semibold text-track-700 hover:underline"
            >
              Open Admin Portal
            </Link>
          </p>
        </div>
      </main>
    );
  }

  const pct =
    stats && stats.approved > 0
      ? Math.round((stats.claimed / stats.approved) * 100)
      : 0;
  const serverNowMs = tickNowMs + clockOffsetMs;

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-5">
      <div className="rounded-2xl bg-abyss text-white p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-track-300">
              {mode === "timer"
                ? "Server-Synced Finish-Line Timer"
                : "Crew Kit-Claiming Booth"}
            </p>
            <h1 className="font-display font-bold text-2xl mt-0.5">
              {activeEvent.title}
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              {formatEventDate(activeEvent.event_date)} | {activeEvent.city}
            </p>
          </div>
          <button
            type="button"
            onClick={lockScanner}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-xs font-semibold text-slate-200 transition-colors duration-150 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setMode("claim");
              setNotice("");
              setError("");
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-colors duration-150 ${
              mode === "claim"
                ? "bg-track-400 text-abyss"
                : "bg-petroleum-900 text-slate-300 border border-petroleum-700 hover:text-white"
            }`}
          >
            <PackageCheck className="w-4 h-4" />
            Kit Claiming
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("timer");
              setNotice("");
              setError("");
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-colors duration-150 ${
              mode === "timer"
                ? "bg-track-400 text-abyss"
                : "bg-petroleum-900 text-slate-300 border border-petroleum-700 hover:text-white"
            }`}
          >
            <Timer className="w-4 h-4" />
            Finish-Line Timer
          </button>
        </div>

        {mode === "claim" && stats && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Live Kits Claimed</span>
              <span className="font-bold text-track-300 tabular-nums">
                {stats.claimed} / {stats.approved} ({pct}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-petroleum-800 overflow-hidden">
              <div
                className="h-full bg-track-400 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${Math.min(1, pct / 100)})` }}
              />
            </div>
            {stats.byShirtSize.some((s) => s.approved > 0 || s.claimed > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {stats.byShirtSize
                  .filter((s) => s.approved > 0 || s.claimed > 0)
                  .map((s) => (
                    <span
                      key={s.code}
                      className="px-2 py-0.5 rounded-md bg-petroleum-900 border border-petroleum-700 text-[11px] font-semibold text-slate-200 tabular-nums"
                    >
                      {s.code}: {s.claimed}/{s.approved}
                    </span>
                  ))}
              </div>
            )}
          </div>
        )}

        {mode === "timer" && (
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
              <span>
                Shared across all crew phones. Scanning a runner uses their
                category&apos;s clock automatically.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => syncTimersFromServer(false)}
                  disabled={syncingTimers}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-slate-200 font-semibold disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${syncingTimers ? "animate-spin" : ""}`}
                  />
                  Sync
                </button>
                <Link
                  href={`/r/${activeEvent.slug}/results`}
                  target="_blank"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-track-300 font-semibold"
                >
                  Live Results
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              {timers.map((t) => {
                const secs = calcTimerDisplay(t, serverNowMs);
                const busyCat = timerBusyId === t.category_id;
                return (
                  <div
                    key={t.category_id}
                    className="rounded-xl bg-petroleum-900 border border-petroleum-700 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-200">
                        {t.name}
                        {t.distance_label ? ` (${t.distance_label})` : ""}
                      </p>
                      <p className="font-mono font-extrabold text-2xl sm:text-3xl text-track-300 tabular-nums tracking-wider">
                        {formatFinishSeconds(secs)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!t.is_running ? (
                        <button
                          type="button"
                          disabled={busyCat}
                          onClick={() => {
                            if (secs > 0) {
                              handleTimerControl(t, "start");
                            } else {
                              setConfirmStartTimer(t);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-abyss text-xs font-extrabold disabled:opacity-50"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {secs > 0 ? "Resume" : "Start Gun"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyCat}
                          onClick={() => handleTimerControl(t, "pause")}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-abyss text-xs font-extrabold disabled:opacity-50"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          Pause
                        </button>
                      )}
                      {secs > 0 && (
                        <button
                          type="button"
                          disabled={busyCat}
                          onClick={() => handleTimerControl(t, "reset")}
                          aria-label={`Reset ${t.name} timer`}
                          className="p-2 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-slate-300 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {timers.length === 0 && (
                <p className="text-xs text-slate-400 py-2">
                  No race categories found for this event.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* QR Camera Scanner & Unified Lookup */}
      <div className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5">
        <QrScanner
          onCodeDetected={handleLookup}
          busy={busy}
          helperText={
            mode === "timer"
              ? "Scans record finish time using the category's live Start Gun clock — online sync required. Open in Chrome/Safari (not in-app browser)."
              : "Online sync required so all crew phones stay updated. Open in Chrome or Safari (not Messenger/Viber in-app browser) for camera scanning."
          }
          inputPlaceholder={
            mode === "timer"
              ? "Runner name, bib #, or code to record finish"
              : "Runner name, bib #, or code (e.g. GENX-XXXXXX)"
          }
          submitLabel={mode === "timer" ? "Record" : "Find"}
        />
      </div>

      {confirmStartTimer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Start Gun"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-paper-200 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-xl text-slate-900">
                Start Gun for {confirmStartTimer.name}?
              </h3>
              <p className="text-sm text-slate-600">
                This starts the live race clock for{" "}
                <strong>
                  {confirmStartTimer.name}
                  {confirmStartTimer.distance_label
                    ? ` (${confirmStartTimer.distance_label})`
                    : ""}
                </strong>{" "}
                across all synced crew phones.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmStartTimer(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-paper-100 text-slate-700 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={timerBusyId === confirmStartTimer.category_id}
                onClick={async () => {
                  const target = confirmStartTimer;
                  setConfirmStartTimer(null);
                  await handleTimerControl(target, "start");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                Yes, Start Gun
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-900">
          {error}
        </div>
      )}

      {/* Recent Finishers */}
      {mode === "timer" && recentFinishers.length > 0 && (
        <div className="rounded-2xl bg-white border border-paper-200 p-4 space-y-2.5">
          <h2 className="font-display font-bold text-base text-slate-900">
            Recent Finishers ({recentFinishers.length})
          </h2>
          <div className="divide-y divide-paper-100">
            {recentFinishers.map((f) => (
              <div
                key={f.bib}
                className="py-2 flex items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className="font-bold text-slate-900">
                    #{f.overall_rank} {f.runner_name}
                  </span>
                  <span className="text-xs text-slate-500 ml-2">
                    {f.category} · Bib {f.bib}
                  </span>
                </div>
                <span className="font-mono font-bold text-track-700 tabular-nums">
                  {f.finish_time}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Kit Claiming Results */}
      {mode === "claim" && matches.length > 0 && (
        <div className="space-y-3">
          {matches.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-2xl text-slate-900">
                    {r.full_name}
                  </h2>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    {r.registration_code}
                    {r.bib_number ? ` · Bib #${r.bib_number}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-3 py-1 rounded-lg bg-abyss text-track-300 text-sm font-extrabold">
                    {activeEvent.singlet_enabled === false &&
                    activeEvent.finisher_shirt_enabled !== false
                      ? `Finisher ${r.shirt_size_code}`
                      : r.shirt_size_code}
                  </span>
                  {activeEvent.singlet_enabled !== false &&
                    activeEvent.finisher_shirt_enabled !== false &&
                    r.finisher_shirt_size &&
                    r.finisher_shirt_size !== r.shirt_size_code && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold">
                        Finisher: {r.finisher_shirt_size}
                      </span>
                    )}
                  {r.category_name && (
                    <span className="px-2.5 py-1 rounded-lg bg-paper-100 text-slate-800 text-xs font-bold">
                      {r.category_name}
                    </span>
                  )}
                </div>
              </div>

              {activeEvent.singlet_enabled !== false &&
                activeEvent.finisher_shirt_enabled !== false &&
                r.finisher_shirt_size && (
                  <p className="text-xs text-slate-600">
                    Singlet:{" "}
                    <strong className="text-slate-900">
                      {r.shirt_size_code}
                    </strong>{" "}
                    · Finisher Shirt:{" "}
                    <strong
                      className={
                        r.finisher_shirt_size !== r.shirt_size_code
                          ? "text-amber-800"
                          : "text-slate-900"
                      }
                    >
                      {r.finisher_shirt_size}
                    </strong>
                    {r.finisher_shirt_size !== r.shirt_size_code && (
                      <span className="ml-1.5 text-[11px] font-bold text-amber-700">
                        (Different sizes!)
                      </span>
                    )}
                  </p>
                )}

              {r.status !== "approved" ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm font-semibold text-amber-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0" />
                  Status: {r.status.toUpperCase()}. Ask the organizer to verify
                  payment before releasing a kit.
                </div>
              ) : r.kit_claimed ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Already claimed ({formatTimestamp(r.kit_claimed_at)}).
                </div>
              ) : (
                <button
                  type="button"
                  disabled={claimingId === r.id}
                  onClick={() => handleClaim(r)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-extrabold text-base transition-colors duration-150 disabled:opacity-50"
                >
                  <PackageCheck className="w-5 h-5" />
                  {claimingId === r.id
                    ? "Releasing kit..."
                    : activeEvent.singlet_enabled !== false &&
                        activeEvent.finisher_shirt_enabled !== false &&
                        r.finisher_shirt_size &&
                        r.finisher_shirt_size !== r.shirt_size_code
                      ? `Mark Kit Claimed (${r.shirt_size_code} / F: ${r.finisher_shirt_size})`
                      : `Mark Kit Claimed (${r.shirt_size_code})`}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
