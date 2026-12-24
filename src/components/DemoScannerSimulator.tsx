"use client";

import {
  Camera,
  CheckCircle2,
  PackageCheck,
  Pause,
  Play,
  RotateCcw,
  Search,
  Timer,
  Trophy
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { QrScanner } from "@/components/QrScanner";
import type { EventWithConfig, RegistrationRecord } from "@/lib/types";

export interface DemoClockState {
  elapsedMs: number;
  runningSinceMs: number | null;
}

export interface DemoFinishResult {
  id: string;
  registrationId: string;
  categoryId: string;
  categoryName: string;
  bibNumber: string;
  runnerName: string;
  elapsedMs: number;
  recordedAt: string;
}

export function createInitialDemoClocks(
  event: EventWithConfig
): Record<string, DemoClockState> {
  const map: Record<string, DemoClockState> = {};
  for (const cat of event.categories) {
    map[cat.id] = { elapsedMs: 0, runningSinceMs: null };
  }
  return map;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

function getClockElapsed(clock: DemoClockState | undefined, nowMs: number): number {
  if (!clock) return 0;
  if (clock.runningSinceMs === null) return clock.elapsedMs;
  return clock.elapsedMs + Math.max(0, nowMs - clock.runningSinceMs);
}

interface DemoScannerSimulatorProps {
  event: EventWithConfig;
  registrations: RegistrationRecord[];
  onToggleClaimed: (reg: RegistrationRecord) => void;
  onInspectRunner: (reg: RegistrationRecord) => void;
  clocks: Record<string, DemoClockState>;
  setClocks: React.Dispatch<
    React.SetStateAction<Record<string, DemoClockState>>
  >;
  finishResults: DemoFinishResult[];
  setFinishResults: React.Dispatch<React.SetStateAction<DemoFinishResult[]>>;
  onNotify: (msg: string) => void;
}

export function DemoScannerSimulator({
  event,
  registrations,
  onToggleClaimed,
  onInspectRunner,
  clocks,
  setClocks,
  finishResults,
  setFinishResults,
  onNotify
}: DemoScannerSimulatorProps) {
  const [simMode, setSimMode] = useState<"claim" | "timer">("claim");
  const [lookupInput, setLookupInput] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRealCamera, setShowRealCamera] = useState(false);

  const [timerInput, setTimerInput] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmStartCatId, setConfirmStartCatId] = useState<string | null>(
    null
  );

  const anyRunning = useMemo(
    () => Object.values(clocks).some((c) => c.runningSinceMs !== null),
    [clocks]
  );

  useEffect(() => {
    if (!anyRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [anyRunning]);

  const approvedRunners = useMemo(
    () => registrations.filter((r) => r.status === "approved"),
    [registrations]
  );

  const claimedCount = useMemo(
    () => approvedRunners.filter((r) => r.kit_claimed).length,
    [approvedRunners]
  );

  const claimPct =
    approvedRunners.length > 0
      ? Math.round((claimedCount / approvedRunners.length) * 100)
      : 0;

  const sizeBreakdown = useMemo(() => {
    return event.shirt_sizes.map((s) => {
      const approved = approvedRunners.filter(
        (r) => r.shirt_size_id === s.id
      ).length;
      const claimed = approvedRunners.filter(
        (r) => r.shirt_size_id === s.id && r.kit_claimed
      ).length;
      return { code: s.size_code, approved, claimed };
    });
  }, [event.shirt_sizes, approvedRunners]);

  const selectedRunner = useMemo(
    () => registrations.find((r) => r.id === selectedId) ?? null,
    [registrations, selectedId]
  );

  const findRunner = (raw: string): RegistrationRecord | undefined => {
    const q = raw.trim().toLowerCase();
    if (!q) return undefined;
    return registrations.find(
      (r) =>
        r.registration_code.toLowerCase() === q ||
        (r.bib_number ?? "").toLowerCase() === q ||
        r.full_name.toLowerCase().includes(q)
    );
  };

  const handleClaimLookup = (raw: string) => {
    const found = findRunner(raw);
    if (!found) {
      setSelectedId(null);
      onNotify("No matching sample runner — try DEMO-21K001 or Riley.");
      return;
    }
    setSelectedId(found.id);
  };

  const startClock = (catId: string) => {
    const now = Date.now();
    setNowMs(now);
    setClocks((prev) => {
      const cur = prev[catId] ?? { elapsedMs: 0, runningSinceMs: null };
      if (cur.runningSinceMs !== null) return prev;
      return {
        ...prev,
        [catId]: { elapsedMs: cur.elapsedMs, runningSinceMs: now }
      };
    });
    const cat = event.categories.find((c) => c.id === catId);
    onNotify(`Start Gun fired for ${cat?.name ?? "category"} (demo clock).`);
  };

  const pauseClock = (catId: string) => {
    const now = Date.now();
    setNowMs(now);
    setClocks((prev) => {
      const cur = prev[catId];
      if (!cur || cur.runningSinceMs === null) return prev;
      return {
        ...prev,
        [catId]: {
          elapsedMs: cur.elapsedMs + Math.max(0, now - cur.runningSinceMs),
          runningSinceMs: null
        }
      };
    });
  };

  const resetAllClocks = () => {
    setClocks(createInitialDemoClocks(event));
    setFinishResults([]);
    setTimerInput("");
    onNotify("All demo clocks and finish times reset to 00:00:00.");
  };

  const recordFinishForRunner = (reg: RegistrationRecord) => {
    if (reg.status !== "approved") {
      onNotify(`${reg.full_name} must be Approved before recording a finish.`);
      return;
    }
    const existing = finishResults.find((f) => f.registrationId === reg.id);
    if (existing) {
      onNotify(
        `${reg.full_name} already finished at ${formatClock(existing.elapsedMs)}.`
      );
      return;
    }
    const clock = clocks[reg.category_id];
    const elapsed = getClockElapsed(clock, Date.now());
    if (elapsed <= 0 && (!clock || clock.runningSinceMs === null)) {
      onNotify(`Start Gun for ${reg.category_name} first!`);
      return;
    }
    const entry: DemoFinishResult = {
      id: `demo-fin-${Date.now()}-${reg.id}`,
      registrationId: reg.id,
      categoryId: reg.category_id,
      categoryName: reg.category_name || "Race",
      bibNumber: reg.bib_number || reg.registration_code,
      runnerName: reg.full_name,
      elapsedMs: elapsed,
      recordedAt: new Date().toISOString()
    };
    setFinishResults((prev) => [...prev, entry]);
    onNotify(
      `Finish recorded: ${entry.runnerName} (${entry.categoryName}) — ${formatClock(
        entry.elapsedMs
      )}!`
    );
  };

  const leaderboardByCategory = useMemo(() => {
    return event.categories.map((cat) => {
      const rows = finishResults
        .filter((f) => f.categoryId === cat.id)
        .sort((a, b) => a.elapsedMs - b.elapsedMs);
      return { category: cat, rows };
    });
  }, [event.categories, finishResults]);

  const confirmStartCat = confirmStartCatId
    ? event.categories.find((c) => c.id === confirmStartCatId) ?? null
    : null;

  return (
    <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-2xl text-slate-900">
            Interactive Race-Day Simulator
          </h3>
          <p className="text-xs text-slate-500">
            Test both kit claiming and finish-line timing using the same sample
            runners — zero camera or backend needed.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Scanner simulator mode"
          className="inline-flex p-1 rounded-xl bg-paper-100 border border-paper-200 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={simMode === "claim"}
            onClick={() => setSimMode("claim")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              simMode === "claim"
                ? "bg-abyss text-track-300"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5" />
            Kit Claiming
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={simMode === "timer"}
            onClick={() => setSimMode("timer")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              simMode === "timer"
                ? "bg-abyss text-track-300"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            Finish-Line Timer
          </button>
        </div>
      </div>

      {/* TAB 1: KIT CLAIMING */}
      {simMode === "claim" && (
        <div className="space-y-4">
          {/* Live Progress + Per-Size Chips */}
          <div className="rounded-xl bg-abyss text-white p-4 space-y-3">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-300 font-medium">
                Live Kits Claimed Progress
              </span>
              <span className="font-bold text-track-300">
                {claimedCount} / {approvedRunners.length} ({claimPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-petroleum-800 overflow-hidden">
              <div
                className="h-full bg-track-400 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${Math.min(1, claimPct / 100)})` }}
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {sizeBreakdown.map((s) => (
                <span
                  key={s.code}
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${
                    s.approved > 0
                      ? "bg-petroleum-900 border-petroleum-700 text-slate-100"
                      : "bg-petroleum-900/50 border-petroleum-800 text-slate-500"
                  }`}
                >
                  {s.code}: {s.claimed}/{s.approved}
                </span>
              ))}
            </div>
          </div>

          {/* Unified Lookup */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleClaimLookup(lookupInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                spellCheck={false}
                placeholder="Runner name, bib #, or code (e.g. DEMO-21K001)"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={!lookupInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold disabled:opacity-50 shrink-0"
            >
              Find
            </button>
          </form>

          {/* Quick-Click Simulate Scan Buttons for Approved Runners */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">
              Simulate Scan (no camera needed):
            </p>
            <div className="flex flex-wrap gap-2">
              {approvedRunners.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setLookupInput(r.registration_code);
                    setSelectedId(r.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors tabular-nums ${
                    selectedId === r.id
                      ? "bg-abyss text-track-300 border-abyss"
                      : r.kit_claimed
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                      : "bg-paper-50 text-slate-800 border-paper-200 hover:border-track-600"
                  }`}
                >
                  {r.kit_claimed && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{r.bib_number || r.registration_code}</span>
                  <span className="font-normal opacity-80">
                    · {r.full_name.split(" ")[0]}
                  </span>
                </button>
              ))}
              {approvedRunners.length === 0 && (
                <span className="text-xs text-slate-400">
                  Approve a pending runner in the Registrations tab first.
                </span>
              )}
            </div>
          </div>

          {/* Selected Runner Result Card */}
          {selectedRunner && (
            <div className="rounded-xl bg-abyss text-white p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-300">
                  {selectedRunner.kit_claimed
                    ? "Race Kit Already Claimed"
                    : "Verified Sample Runner"}
                </p>
                <p className="font-display font-bold text-3xl">
                  {selectedRunner.full_name}
                </p>
                <p className="text-sm text-track-300 tabular-nums mt-0.5">
                  Bib {selectedRunner.bib_number || "Pending"} ·{" "}
                  {selectedRunner.category_name} · Singlet{" "}
                  <strong>{selectedRunner.shirt_size_code}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedRunner.status === "approved" ? (
                  <button
                    type="button"
                    onClick={() => onToggleClaimed(selectedRunner)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold transition-colors ${
                      selectedRunner.kit_claimed
                        ? "bg-petroleum-800 hover:bg-petroleum-700 text-slate-200 border border-petroleum-600"
                        : "bg-track-400 hover:bg-track-300 text-abyss"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {selectedRunner.kit_claimed
                      ? "Claimed (Click to Undo)"
                      : "Confirm Kit Claimed"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onInspectRunner(selectedRunner)}
                    className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-abyss text-sm font-extrabold"
                  >
                    Inspect Payment First
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Optional Real Camera Scanner Toggle */}
          <div className="pt-2 border-t border-paper-200 space-y-3">
            <button
              type="button"
              onClick={() => setShowRealCamera((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-abyss underline underline-offset-2"
            >
              <Camera className="w-3.5 h-3.5" />
              {showRealCamera
                ? "Hide camera scanner"
                : "Optional: use phone camera with demo QR"}
            </button>
            {showRealCamera && (
              <QrScanner
                onCodeDetected={(code) => {
                  setLookupInput(code);
                  handleClaimLookup(code);
                }}
                helperText="Point camera at a demo QR pass, or use the quick Simulate Scan buttons above."
                inputPlaceholder="Code, bib #, or runner name"
                submitLabel="Find"
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FINISH-LINE TIMER */}
      {simMode === "timer" && (
        <div className="space-y-5">
          <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 text-xs text-sky-950 font-medium flex flex-wrap items-center justify-between gap-2">
            <span>
              Demo mode — timer runs locally in your browser. Real races sync
              live across all crew phones.
            </span>
            <button
              type="button"
              onClick={resetAllClocks}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-sky-300 text-sky-900 font-bold hover:bg-sky-100"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Clocks
            </button>
          </div>

          {/* Per-Category Ticking Clocks */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {event.categories.map((cat) => {
              const clock = clocks[cat.id];
              const isRunning = clock?.runningSinceMs !== null && Boolean(clock);
              const elapsed = getClockElapsed(clock, nowMs);
              const catApproved = approvedRunners.filter(
                (r) => r.category_id === cat.id
              );

              return (
                <div
                  key={cat.id}
                  className="rounded-xl bg-abyss text-white border border-petroleum-800 p-4 space-y-3"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-300">
                      {cat.name}
                    </p>
                    <p className="font-mono font-extrabold text-3xl text-track-300 tabular-nums tracking-wider mt-0.5">
                      {formatClock(elapsed)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isRunning ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (elapsed > 0) {
                            startClock(cat.id);
                          } else {
                            setConfirmStartCatId(cat.id);
                          }
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-abyss text-xs font-extrabold"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {elapsed > 0 ? "Resume" : "Start Gun"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => pauseClock(cat.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-abyss text-xs font-extrabold"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        Pause
                      </button>
                    )}
                  </div>

                  {/* Simulate Finish Scan buttons for runners in this category */}
                  {(isRunning || elapsed > 0) && (
                    <div className="pt-2 border-t border-petroleum-800 space-y-1.5">
                      <p className="text-[11px] text-slate-400 font-semibold">
                        Simulate Finish Scan:
                      </p>
                      {catApproved.map((r) => {
                        const fin = finishResults.find(
                          (f) => f.registrationId === r.id
                        );
                        return (
                          <button
                            key={r.id}
                            type="button"
                            disabled={Boolean(fin)}
                            onClick={() => recordFinishForRunner(r)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                              fin
                                ? "bg-emerald-950/60 border border-emerald-800 text-emerald-300 cursor-default"
                                : "bg-petroleum-900 hover:bg-petroleum-800 border border-petroleum-700 text-white"
                            }`}
                          >
                            <span className="truncate">
                              {r.bib_number || r.registration_code} ·{" "}
                              {r.full_name.split(" ")[0]}
                            </span>
                            <span className="shrink-0 font-mono text-[11px]">
                              {fin ? formatClock(fin.elapsedMs) : "Tap to Finish"}
                            </span>
                          </button>
                        );
                      })}
                      {catApproved.length === 0 && (
                        <p className="text-[11px] text-slate-500">
                          No approved runners in this category.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Manual Bib / Code Finish Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const found = findRunner(timerInput);
              if (!found) {
                onNotify("No sample runner found — try bib 21K-001 or DEMO-10K001.");
                return;
              }
              recordFinishForRunner(found);
              setTimerInput("");
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={timerInput}
                onChange={(e) => setTimerInput(e.target.value)}
                spellCheck={false}
                placeholder="Type bib # or code to record finish time (e.g. 21K-001)"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={!timerInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold disabled:opacity-50 shrink-0"
            >
              Record
            </button>
          </form>

          {/* Live Mock Results Leaderboard */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-track-700" />
              <h4 className="font-display font-bold text-lg text-slate-900">
                Live Mock Results Leaderboard ({finishResults.length})
              </h4>
            </div>

            {finishResults.length === 0 ? (
              <div className="rounded-xl bg-paper-50 border border-dashed border-paper-300 p-5 text-center text-xs text-slate-500">
                Fire <strong>Start Gun</strong> on any distance above, then tap{" "}
                <strong>Simulate Finish Scan</strong> to watch rankings populate
                live.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {leaderboardByCategory
                  .filter((g) => g.rows.length > 0)
                  .map(({ category, rows }) => (
                    <div
                      key={category.id}
                      className="rounded-xl bg-paper-50 border border-paper-200 p-3.5 space-y-2"
                    >
                      <p className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                        {category.name}
                      </p>
                      <div className="space-y-1.5">
                        {rows.map((row, idx) => (
                          <div
                            key={row.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-white border border-paper-200 px-2.5 py-2 text-xs tabular-nums"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-extrabold text-track-700 shrink-0">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 truncate">
                                  {row.runnerName}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Bib {row.bibNumber}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono font-extrabold text-abyss shrink-0">
                              {formatClock(row.elapsedMs)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Start Gun Confirm Modal */}
      {confirmStartCat && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Start Gun"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-paper-200 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-xl text-slate-900">
                Start Gun for {confirmStartCat.name}?
              </h3>
              <p className="text-sm text-slate-600">
                Starts the simulated demo clock for{" "}
                <strong>{confirmStartCat.name}</strong> in your browser.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmStartCatId(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-paper-100 text-slate-700 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmStartCat.id;
                  setConfirmStartCatId(null);
                  startClock(id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                <Play className="w-4 h-4" />
                Yes, Start Gun
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
