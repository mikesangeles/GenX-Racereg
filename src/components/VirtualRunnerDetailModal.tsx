"use client";

import { Award, Calendar, Flame, Footprints, X } from "lucide-react";
import { useEffect } from "react";
import type {
  VirtualLeaderboardRow,
  VirtualRunnerPublicDetail
} from "@/lib/types";
import {
  computeOverachieverBadge,
  computeTrophyBadges,
  isPlaceholderClubName
} from "@/lib/virtual";

interface VirtualRunnerDetailModalProps {
  open: boolean;
  onClose: () => void;
  row: VirtualLeaderboardRow | null;
  rank: number;
  rankLabel: string;
  detail: VirtualRunnerPublicDetail | null;
  loading: boolean;
  error: string;
}

function getRankAccentClass(rank: number): string {
  if (rank === 1) {
    return "bg-amber-400/20 border-amber-400/70 text-amber-200";
  }
  if (rank === 2) {
    return "bg-slate-200/20 border-slate-300/60 text-slate-100";
  }
  if (rank === 3) {
    return "bg-cyan-400/20 border-cyan-300/60 text-cyan-200";
  }
  return "bg-white/10 border-white/20 text-slate-100";
}

/**
 * Public-safe runner detail modal/drawer for the Virtual Run leaderboard.
 * Zero Supabase Storage calls. Displays strictly allow-listed fields only.
 */
export function VirtualRunnerDetailModal({
  open,
  onClose,
  row,
  rank,
  rankLabel,
  detail,
  loading,
  error
}: VirtualRunnerDetailModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !row) return null;

  const displayName = detail?.display_name || row.display_name || "Runner";
  const bibNumber = detail?.bib_number || row.bib_number || "";
  const rawClub = detail?.club_name ?? row.club_name ?? "";
  const clubName =
    rawClub && !isPlaceholderClubName(rawClub) ? rawClub.trim() : "";
  const categoryLabel =
    detail?.distance_label ||
    row.distance_label ||
    detail?.category_name ||
    row.category_name;
  const targetKm = Number(detail?.target_km ?? row.target_km ?? 0);
  const verifiedKm = Number(detail?.verified_km ?? row.verified_km ?? 0);
  const progressPct = Math.min(
    100,
    Math.round(Number(detail?.progress_pct ?? row.progress_pct ?? 0))
  );
  const finisherVerified = Boolean(
    detail?.finisher_verified ?? row.finisher_verified
  );
  const bonus = computeOverachieverBadge(verifiedKm, targetKm, finisherVerified);

  const earnedBadges = detail
    ? computeTrophyBadges({
        logs: detail.recent_runs.map((r) => ({
          status: "approved",
          run_date: r.run_date,
          distance_km: r.distance_km
        })),
        verifiedKm,
        targetKm,
        finisherVerified
      }).filter((b) => b.earned)
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} progress summary`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-paper-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-abyss text-white px-4 py-4 sm:px-5 rounded-t-2xl flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`inline-flex items-center justify-center min-w-[2.75rem] h-10 px-2 rounded-xl border font-display font-extrabold text-base tabular-nums shrink-0 ${getRankAccentClass(rank)}`}
            >
              {rankLabel}
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-xl leading-tight break-words">
                {displayName}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300 mt-1">
                {bibNumber && (
                  <span className="font-mono text-cyan-200 font-semibold">
                    Bib {bibNumber}
                  </span>
                )}
                {categoryLabel && <span>{categoryLabel}</span>}
              </div>
              {clubName && (
                <p className="text-xs font-semibold text-cyan-100/90 mt-0.5 break-words">
                  {clubName}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close runner details"
            className="p-2 -mr-1 -mt-1 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Progress summary */}
          <div className="rounded-xl bg-paper-50 border border-paper-200 p-3.5 space-y-2.5">
            <div className="flex items-end justify-between gap-2 tabular-nums">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Approved KM
                </p>
                <p className="font-display font-extrabold text-3xl text-abyss leading-none mt-1">
                  {verifiedKm.toFixed(2)} km
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold text-track-700">
                  {progressPct}% goal
                </p>
                {targetKm > 0 && (
                  <p className="text-[11px] text-slate-500">
                    of {targetKm} km
                  </p>
                )}
              </div>
            </div>
            <div className="h-2.5 w-full rounded-full bg-paper-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  finisherVerified ? "bg-emerald-600" : "bg-track-600"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {bonus && (
              <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 inline-flex items-center gap-1.5">
                {bonus.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={bonus.image}
                    alt={bonus.shortLabel ?? bonus.tier ?? "Achievement badge"}
                    className="w-4 h-4 object-contain shrink-0"
                  />
                )}
                <span>
                  {bonus.tier} · +{bonus.bonusKm.toFixed(2)} km bonus
                </span>
              </p>
            )}
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
            <div className="rounded-xl bg-white border border-paper-200 p-3 flex items-center gap-2.5">
              <Footprints className="w-5 h-5 text-track-700 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Approved Runs
                </p>
                <p className="font-display font-extrabold text-xl text-slate-900 leading-tight">
                  {detail ? detail.approved_run_count : loading ? "…" : "—"}
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-white border border-paper-200 p-3 flex items-center gap-2.5">
              <Flame className="w-5 h-5 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Current Streak
                </p>
                <p className="font-display font-extrabold text-xl text-slate-900 leading-tight">
                  {detail
                    ? `${detail.current_streak} ${detail.current_streak === 1 ? "day" : "days"}`
                    : loading
                      ? "…"
                      : "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Earned Active Badges Only */}
          {earnedBadges.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-track-700" />
                Earned Badges ({earnedBadges.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {earnedBadges.map((badge) => (
                  <div
                    key={badge.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-paper-50 border border-paper-200 text-xs font-bold text-slate-800"
                    title={badge.rule}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={badge.image}
                      alt={badge.title}
                      className="w-6 h-6 object-contain shrink-0"
                    />
                    <span>{badge.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Approved Runs (date + distance only, max 10) */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-track-700" />
              Recent Approved Runs
            </p>
            {loading && !detail ? (
              <p className="text-xs text-slate-500 py-2">
                Loading approved runs…
              </p>
            ) : error && !detail ? (
              <p className="text-xs text-slate-500 py-2">{error}</p>
            ) : detail && detail.recent_runs.length > 0 ? (
              <ul className="divide-y divide-paper-100 rounded-xl border border-paper-200 bg-paper-50/50 overflow-hidden">
                {detail.recent_runs.map((run, idx) => (
                  <li
                    key={`${run.run_date}-${run.distance_km}-${idx}`}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <span className="font-medium text-slate-700">
                      {run.run_date}
                    </span>
                    <span className="font-bold text-abyss">
                      {run.distance_km.toFixed(2)} km
                    </span>
                  </li>
                ))}
              </ul>
            ) : detail ? (
              <p className="text-xs text-slate-500 py-2">
                No approved runs logged yet.
              </p>
            ) : (
              <p className="text-xs text-slate-500 py-2">
                Detailed run history will appear once enabled for this event.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
