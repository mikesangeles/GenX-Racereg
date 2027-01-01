"use client";

import { Trophy, Users, X } from "lucide-react";
import { useEffect } from "react";

export interface ClubTitleLaneStanding {
  id: "total_km" | "avg_km" | "completion_pct";
  label: string;
  titleLabel: string;
  minMembers: number;
  eligible: boolean;
  neededMembers: number;
  rank: number;
  rankLabel: string;
  metricValue: string;
}

export interface ClubTopContributor {
  displayName: string;
  categoryLabel: string;
  verifiedKm: number;
}

export interface VirtualClubDetailData {
  key: string;
  label: string;
  memberCount: number;
  totalKm: number;
  avgKm: number;
  finishersCount: number;
  completionPct: number;
  standings: ClubTitleLaneStanding[];
  topContributors: ClubTopContributor[];
}

interface VirtualClubDetailModalProps {
  open: boolean;
  onClose: () => void;
  club: VirtualClubDetailData | null;
}

function getRankBadgeClass(rank: number, eligible: boolean): string {
  if (!eligible || rank === 0) {
    return "bg-paper-100 border border-paper-200 text-slate-400";
  }
  if (rank === 1) {
    return "bg-amber-400/20 border border-amber-400/70 text-amber-800";
  }
  if (rank === 2) {
    return "bg-slate-200/80 border border-slate-300 text-slate-800";
  }
  if (rank === 3) {
    return "bg-cyan-500/15 border border-cyan-500/50 text-cyan-800";
  }
  return "bg-paper-100 border border-paper-200 text-abyss";
}

/**
 * Public-safe club detail modal/drawer for the Virtual Run leaderboard.
 * Zero database queries and zero Supabase Storage calls — strictly derived
 * in client memory from already-loaded public leaderboard rows.
 */
export function VirtualClubDetailModal({
  open,
  onClose,
  club
}: VirtualClubDetailModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !club) return null;

  const memberLabel = club.memberCount === 1 ? "member" : "members";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${club.label} club summary`}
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
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-cyan-300/35 bg-cyan-500/15 text-cyan-200 shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-xl leading-tight break-words">
                {club.label}
              </h3>
              <p className="text-xs text-cyan-100/85 mt-1 tabular-nums">
                {club.memberCount} registered {memberLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close club details"
            className="p-2 -mr-1 -mt-1 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Core aggregate stats */}
          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
            <div className="rounded-xl bg-paper-50 border border-paper-200 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Approved
              </p>
              <p className="font-display font-extrabold text-2xl text-abyss leading-tight mt-0.5">
                {club.totalKm.toFixed(1)} km
              </p>
            </div>
            <div className="rounded-xl bg-paper-50 border border-paper-200 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Avg / Member
              </p>
              <p className="font-display font-extrabold text-2xl text-track-700 leading-tight mt-0.5">
                {club.avgKm.toFixed(1)} km
              </p>
            </div>
            <div className="rounded-xl bg-white border border-paper-200 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Finishers
              </p>
              <p className="font-display font-extrabold text-xl text-slate-900 leading-tight mt-0.5">
                {club.finishersCount}/{club.memberCount}
              </p>
            </div>
            <div className="rounded-xl bg-white border border-paper-200 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Completion
              </p>
              <p className="font-display font-extrabold text-xl text-slate-900 leading-tight mt-0.5">
                {club.completionPct.toFixed(0)}%
              </p>
            </div>
          </div>

          {/* Official title lanes */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-track-700" />
              Official Title Standings
            </p>
            <ul className="divide-y divide-paper-100 rounded-xl border border-paper-200 overflow-hidden bg-white">
              {club.standings.map((lane) => (
                <li
                  key={lane.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 min-w-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`inline-flex items-center justify-center min-w-[2.5rem] h-8 px-1.5 rounded-lg font-display font-extrabold text-xs tabular-nums shrink-0 ${getRankBadgeClass(
                        lane.rank,
                        lane.eligible
                      )}`}
                    >
                      {lane.eligible ? lane.rankLabel : "—"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {lane.label}{" "}
                        <span className="font-normal text-slate-500">
                          · min {lane.minMembers}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {lane.titleLabel}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-xs font-extrabold text-abyss whitespace-nowrap">
                      {lane.metricValue}
                    </p>
                    {lane.eligible ? (
                      <p className="text-[10px] font-bold text-emerald-700 whitespace-nowrap">
                        Eligible
                      </p>
                    ) : (
                      <p className="text-[10px] font-bold text-amber-700 whitespace-nowrap">
                        Needs {lane.neededMembers} more
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Optional Top Contributors (max 5, already-masked display name, category, total approved KM only) */}
          {club.topContributors.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Top Contributors
              </p>
              <ul className="divide-y divide-paper-100 rounded-xl border border-paper-200 bg-paper-50/50 overflow-hidden">
                {club.topContributors.map((member, idx) => (
                  <li
                    key={`${member.displayName}-${member.categoryLabel}-${idx}`}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 truncate">
                        {member.displayName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {member.categoryLabel}
                      </p>
                    </div>
                    <span className="font-display font-extrabold text-sm text-abyss whitespace-nowrap shrink-0">
                      {member.verifiedKm.toFixed(2)} km
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
