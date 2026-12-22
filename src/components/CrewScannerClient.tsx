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
  RotateCcw,
  Search,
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
}

interface SafeRunner {
  id: string;
  full_name: string;
  registration_code: string;
  bib_number: string | null;
  category_name: string;
  shirt_size_code: string;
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

export function CrewScannerClient() {
  const searchParams = useSearchParams();
  const initialSlug = (searchParams.get("event") ?? "").trim().toLowerCase();

  const [eventSlug, setEventSlug] = useState(initialSlug);
  const [pin, setPin] = useState("");
  const [activeEvent, setActiveEvent] = useState<CrewEventInfo | null>(null);
  const [stats, setStats] = useState<CrewStats | null>(null);
  const [mode, setMode] = useState<"claim" | "timer">("claim");
  const [matches, setMatches] = useState<SafeRunner[]>([]);
  const [manualQuery, setManualQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Finish-line stopwatch state (persisted per event in localStorage)
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerStartMs, setTimerStartMs] = useState<number | null>(null);
  const [accumulatedSecs, setAccumulatedSecs] = useState(0);
  const [displaySecs, setDisplaySecs] = useState(0);
  const [recentFinishers, setRecentFinishers] = useState<RecordedFinisher[]>([]);

  const timerKey = activeEvent ? `genx-racereg-timer-${activeEvent.slug}` : "";

  useEffect(() => {
    if (!timerKey || typeof window === "undefined") return;
    try {
      const saved = JSON.parse(
        window.localStorage.getItem(timerKey) ?? "null"
      ) as {
        running?: boolean;
        startMs?: number | null;
        accumulated?: number;
      } | null;
      if (saved) {
        setTimerRunning(Boolean(saved.running));
        setTimerStartMs(saved.startMs ?? null);
        setAccumulatedSecs(saved.accumulated ?? 0);
      }
    } catch {
      // ignore corrupted state
    }
  }, [timerKey]);

  useEffect(() => {
    if (!timerKey || typeof window === "undefined") return;
    window.localStorage.setItem(
      timerKey,
      JSON.stringify({
        running: timerRunning,
        startMs: timerStartMs,
        accumulated: accumulatedSecs
      })
    );
  }, [timerKey, timerRunning, timerStartMs, accumulatedSecs]);

  useEffect(() => {
    const compute = () => {
      if (timerRunning && timerStartMs) {
        return Math.max(
          0,
          Math.floor(accumulatedSecs + (Date.now() - timerStartMs) / 1000)
        );
      }
      return Math.max(0, Math.floor(accumulatedSecs));
    };
    setDisplaySecs(compute());
    if (!timerRunning) return;
    const id = window.setInterval(() => setDisplaySecs(compute()), 250);
    return () => window.clearInterval(id);
  }, [timerRunning, timerStartMs, accumulatedSecs]);

  const startTimer = () => {
    if (timerRunning) return;
    setTimerStartMs(Date.now());
    setTimerRunning(true);
  };

  const pauseTimer = () => {
    if (!timerRunning || !timerStartMs) return;
    setAccumulatedSecs(
      (prev) => prev + Math.max(0, (Date.now() - timerStartMs) / 1000)
    );
    setTimerStartMs(null);
    setTimerRunning(false);
  };

  const resetTimer = () => {
    if (
      displaySecs > 0 &&
      !window.confirm("Reset the finish-line stopwatch back to 00:00:00?")
    ) {
      return;
    }
    setTimerRunning(false);
    setTimerStartMs(null);
    setAccumulatedSecs(0);
    setDisplaySecs(0);
  };

  const authenticate = useCallback(async (slugVal: string, pinVal: string) => {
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
        error?: string;
      };
      if (!res.ok || !json.event || !json.stats) {
        throw new Error(json.error || "Invalid event slug or Crew PIN.");
      }
      setActiveEvent(json.event);
      setStats(json.stats);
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
  }, []);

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
      const secs =
        timerRunning && timerStartMs
          ? Math.max(
              1,
              Math.floor(accumulatedSecs + (Date.now() - timerStartMs) / 1000)
            )
          : Math.max(0, Math.floor(accumulatedSecs));
      if (secs <= 0) {
        setError("Tap Start Gun on the stopwatch before scanning finishers.");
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
            action: "record_finish",
            query: query.trim(),
            finishSeconds: secs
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
        setManualQuery("");
        setNotice(
          json.alreadyRecorded
            ? `${entry.runner_name} already finished at ${entry.finish_time} (#${entry.overall_rank}).`
            : `Recorded: ${entry.runner_name} — ${entry.finish_time} (#${entry.overall_rank} overall)!`
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not record finish time."
        );
      } finally {
        setBusy(false);
      }
    },
    [activeEvent, pin, timerRunning, timerStartMs, accumulatedSecs]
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

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-5">
      <div className="rounded-2xl bg-abyss text-white p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-track-300">
              {mode === "timer"
                ? "Finish-Line QR Timer"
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
            {stats.byShirtSize.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {stats.byShirtSize.map((s) => (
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
          <div className="rounded-xl bg-petroleum-900 border border-petroleum-700 p-4 text-center space-y-3">
            <p className="font-mono font-extrabold text-4xl sm:text-5xl text-track-300 tabular-nums tracking-wider">
              {formatFinishSeconds(displaySecs)}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {!timerRunning ? (
                <button
                  type="button"
                  onClick={startTimer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-abyss text-xs font-extrabold transition-colors duration-150"
                >
                  <Play className="w-4 h-4" />
                  {displaySecs > 0 ? "Resume" : "Start Gun"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pauseTimer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-abyss text-xs font-extrabold transition-colors duration-150"
                >
                  <Pause className="w-4 h-4" />
                  Pause
                </button>
              )}
              <button
                type="button"
                onClick={resetTimer}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-slate-200 text-xs font-semibold transition-colors duration-150"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
              <Link
                href={`/r/${activeEvent.slug}/results`}
                target="_blank"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-track-300 text-xs font-semibold transition-colors duration-150"
              >
                Live Results
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* QR Camera Scanner */}
      <div className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5 space-y-4">
        <QrScanner
          onCodeDetected={handleLookup}
          placeholder={
            mode === "timer"
              ? "Scan QR or type bib # to record finish..."
              : "Paste code or bib #..."
          }
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLookup(manualQuery);
          }}
          className="flex gap-2 pt-2 border-t border-paper-200"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder={
                mode === "timer"
                  ? "Type bib # or code to record finish time..."
                  : "Search runner name, bib #, or code..."
              }
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !manualQuery.trim()}
            className="px-4 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-900 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-50"
          >
            {mode === "timer" ? "Record" : "Find"}
          </button>
        </form>
      </div>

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
                    {r.shirt_size_code}
                  </span>
                  {r.category_name && (
                    <span className="px-2.5 py-1 rounded-lg bg-paper-100 text-slate-800 text-xs font-bold">
                      {r.category_name}
                    </span>
                  )}
                </div>
              </div>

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
