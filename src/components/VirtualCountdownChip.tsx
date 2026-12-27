"use client";

import { Clock, Flag, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { computeCountdownState } from "@/lib/virtual";

interface VirtualCountdownChipProps {
  challengeStartDate?: string | null;
  challengeEndDate?: string | null;
  graceDays?: number | null;
}

export function VirtualCountdownChip({
  challengeStartDate,
  challengeEndDate,
  graceDays
}: VirtualCountdownChipProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const state = computeCountdownState(
    challengeStartDate,
    challengeEndDate,
    graceDays,
    nowMs
  );
  if (!state) return null;

  const styles =
    state.phase === "before"
      ? "bg-amber-100 border-amber-300 text-amber-950"
      : state.phase === "active"
        ? "bg-emerald-100 border-emerald-300 text-emerald-950"
        : state.phase === "grace"
          ? "bg-rose-100 border-rose-300 text-rose-950"
          : "bg-slate-200 border-slate-300 text-slate-800";

  const Icon =
    state.phase === "before"
      ? Clock
      : state.phase === "ended"
        ? Trophy
        : Flag;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-extrabold tabular-nums whitespace-nowrap ${styles}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {state.label}
    </span>
  );
}
