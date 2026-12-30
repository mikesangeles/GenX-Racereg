"use client";

import { ArrowLeft, Award, CheckCircle2, Clock, Search, Sparkles, Trophy, Users, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { EventWithConfig, VirtualLeaderboardRow } from "@/lib/types";
import { computeOverachieverBadge, isPlaceholderClubName } from "@/lib/virtual";
import { VirtualCommunityPulse } from "./VirtualCommunityPulse";

interface VirtualLeaderboardClientProps {
  slug: string;
  event: EventWithConfig | null;
  rows: VirtualLeaderboardRow[];
}

function safeDisplayName(raw: string): string {
  const trimmed = String(raw ?? "").trim();
  return trimmed || "Runner";
}

function parseDistanceKm(label: string): number {
  const match = String(label ?? "").match(/(\d+(?:\.\d+)?)/);
  return match ? Number.parseFloat(match[1]) : Number.POSITIVE_INFINITY;
}

export function VirtualLeaderboardClient({
  slug,
  event,
  rows
}: VirtualLeaderboardClientProps) {
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [viewMode, setViewMode] = useState<"individual" | "clubs">("individual");
  const [searchQuery, setSearchQuery] = useState("");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.distance_label || r.category_name) {
        set.add(r.distance_label || r.category_name);
      }
    }
    return Array.from(set).sort((a, b) => {
      const diff = parseDistanceKm(a) - parseDistanceKm(b);
      return diff !== 0 ? diff : a.localeCompare(b);
    });
  }, [rows]);

  const filtered = useMemo(() => {
    if (selectedCategory === "ALL") return rows;
    return rows.filter(
      (r) => (r.distance_label || r.category_name) === selectedCategory
    );
  }, [rows, selectedCategory]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const rankedIndividual = useMemo(
    () => filtered.map((row, idx) => ({ row, displayRank: idx + 1 })),
    [filtered]
  );

  const visibleIndividual = useMemo(() => {
    if (!normalizedQuery) return rankedIndividual;
    return rankedIndividual.filter(({ row }) => {
      const name = safeDisplayName(row.display_name).toLowerCase();
      const club = String(row.club_name ?? "").toLowerCase();
      return name.includes(normalizedQuery) || club.includes(normalizedQuery);
    });
  }, [rankedIndividual, normalizedQuery]);

  const clubRows = useMemo(() => {
    const map = new Map<
      string,
      { label: string; totalKm: number; runnerCount: number; finishersCount: number }
    >();
    for (const r of filtered) {
      const raw = String(r.club_name ?? "").trim();
      if (isPlaceholderClubName(raw)) continue;
      const key = raw.toLowerCase();
      const existing = map.get(key) ?? {
        label: raw,
        totalKm: 0,
        runnerCount: 0,
        finishersCount: 0
      };
      existing.totalKm += Number(r.verified_km ?? 0);
      existing.runnerCount += 1;
      if (r.finisher_verified) existing.finishersCount += 1;
      map.set(key, existing);
    }
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        totalKm: Math.round(entry.totalKm * 100) / 100
      }))
      .sort((a, b) => b.totalKm - a.totalKm || b.finishersCount - a.finishersCount)
      .map((entry, idx) => ({ ...entry, displayRank: idx + 1 }));
  }, [filtered]);

  const visibleClubs = useMemo(() => {
    if (!normalizedQuery) return clubRows;
    return clubRows.filter((club) =>
      club.label.toLowerCase().includes(normalizedQuery)
    );
  }, [clubRows, normalizedQuery]);

  return (
    <main className="w-full max-w-4xl mx-auto px-3.5 sm:px-6 py-5 sm:py-10 space-y-4 sm:space-y-6 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/r/${slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-abyss"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          Back to Event
        </Link>
        <Link
          href="/pass"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-track-700 hover:text-abyss"
        >
          Submit Run / Check Pass &rarr;
        </Link>
      </div>

      <section className="rounded-2xl bg-abyss text-white p-4 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-300/40 text-indigo-100 text-[11px] font-extrabold uppercase tracking-wide mb-2">
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            Virtual Run Leaderboard
          </span>
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight break-words">
            {event?.title ?? "Virtual Challenge Leaderboard"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            No contact details, emails, or addresses are ever shown publicly.
          </p>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 sm:py-3 text-center shrink-0 tabular-nums self-start sm:self-auto">
          <p className="text-[11px] uppercase tracking-wider text-slate-300">
            Finishers
          </p>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-track-300">
            {rows.filter((r) => r.finisher_verified).length}
          </p>
        </div>
      </section>

      <VirtualCommunityPulse slug={slug} />

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex p-1 rounded-xl bg-white border border-paper-200 shadow-sm">
          <button
            type="button"
            onClick={() => setViewMode("individual")}
            className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition-colors text-center ${
              viewMode === "individual"
                ? "bg-abyss text-track-300"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Individual
          </button>
          <button
            type="button"
            onClick={() => setViewMode("clubs")}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition-colors ${
              viewMode === "clubs"
                ? "bg-abyss text-track-300"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            Clubs / Teams
          </button>
        </div>

        {categories.length > 1 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                selectedCategory === "ALL"
                  ? "bg-abyss text-white"
                  : "bg-white border border-paper-200 text-slate-700 hover:bg-paper-100"
              }`}
            >
              All ({rows.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  selectedCategory === cat
                    ? "bg-abyss text-white"
                    : "bg-white border border-paper-200 text-slate-700 hover:bg-paper-100"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Search bar for both Individual and Clubs / Teams views */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            viewMode === "clubs"
              ? "Search team / club name..."
              : "Search runner or team name..."
          }
          aria-label={
            viewMode === "clubs"
              ? "Search team or club name"
              : "Search runner or team name"
          }
          className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white border border-paper-200 shadow-sm text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-track-400/50 focus:border-track-500"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-paper-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {viewMode === "clubs" ? (
        <section className="rounded-2xl bg-white border border-paper-200 overflow-hidden shadow-sm">
          {visibleClubs.length === 0 ? (
            <div className="p-8 sm:p-10 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                {normalizedQuery
                  ? `No teams match "${searchQuery.trim()}".`
                  : "No clubs or teams on the board yet."}
              </p>
              {normalizedQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-xs font-bold text-track-700 hover:underline"
                >
                  Clear search
                </button>
              ) : (
                <p className="text-xs text-slate-500">
                  Want your crew on the board? Add your Club / Team name on signup or /pass.
                </p>
              )}
            </div>
          ) : (
            <div className="divide-y divide-paper-100">
              {visibleClubs.map((club) => (
                <div
                  key={club.label}
                  className="p-3.5 sm:px-5 flex items-start sm:items-center justify-between gap-2.5 sm:gap-3"
                >
                  <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2 py-1 rounded-lg bg-paper-100 font-display font-extrabold text-sm text-abyss tabular-nums shrink-0">
                      #{club.displayRank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 text-sm sm:text-base leading-snug break-words">
                        {club.label}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {club.runnerCount}{" "}
                        {club.runnerCount === 1 ? "runner" : "runners"} ·{" "}
                        {club.finishersCount}{" "}
                        {club.finishersCount === 1 ? "finisher" : "finishers"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums pl-1">
                    <p className="font-display font-extrabold text-base sm:text-xl text-track-700 whitespace-nowrap">
                      {club.totalKm.toFixed(2)} km
                    </p>
                    <p className="text-[10px] uppercase tracking-wide text-slate-400 font-bold whitespace-nowrap">
                      Total Verified
                    </p>
                  </div>
                </div>
              ))}
              <p className="px-4 py-3 bg-paper-50 text-xs text-slate-500 text-center">
                Want your crew on the board? Add your Club / Team name on signup or /pass.
              </p>
            </div>
          )}
        </section>
      ) : (
      <section className="rounded-2xl bg-white border border-paper-200 overflow-hidden shadow-sm">
        {visibleIndividual.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-2">
            <Award className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              {normalizedQuery
                ? `No runners match "${searchQuery.trim()}".`
                : "No verified runs logged yet."}
            </p>
            {normalizedQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-xs font-bold text-track-700 hover:underline"
              >
                Clear search
              </button>
            ) : (
              <p className="text-xs text-slate-500">
                Once organizers verify submitted proof screenshots, runners appear here automatically.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Mobile & small-tablet card layout — zero horizontal scroll */}
            <ul className="md:hidden divide-y divide-paper-100">
              {visibleIndividual.map(({ row, displayRank }, idx) => {
                const pct = Math.min(100, Math.round(Number(row.progress_pct)));
                const bonus = computeOverachieverBadge(
                  Number(row.verified_km),
                  Number(row.target_km),
                  Boolean(row.finisher_verified)
                );
                return (
                  <li
                    key={`m-${safeDisplayName(row.display_name)}-${row.rank}-${idx}`}
                    className="p-3.5 sm:p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2 py-1 rounded-lg bg-paper-100 font-display font-extrabold text-sm text-abyss tabular-nums shrink-0">
                          #{displayRank}
                        </span>
                        <p className="font-bold text-slate-900 text-[15px] leading-snug break-words min-w-0">
                          {safeDisplayName(row.display_name)}
                        </p>
                      </div>
                      {row.finisher_verified ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-paper-100 border border-paper-200 text-slate-700 text-[11px] font-semibold whitespace-nowrap shrink-0">
                          <Clock className="w-3 h-3" />
                          In Progress
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pl-[2.875rem]">
                      <span className="text-xs font-semibold text-slate-500">
                        {row.distance_label || row.category_name}
                      </span>
                      {row.club_name && !isPlaceholderClubName(row.club_name) && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-paper-100 border border-paper-200 text-[10px] font-semibold text-slate-600 break-words max-w-full leading-tight">
                          {row.club_name}
                        </span>
                      )}
                      {bonus?.shortLabel && (
                        <span
                          title={`${bonus.tier} · +${bonus.bonusKm.toFixed(2)} km bonus`}
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border text-[10px] font-extrabold whitespace-nowrap ${
                            bonus.tone === "gold"
                              ? "bg-amber-50 border-amber-300 text-amber-900"
                              : "bg-track-50 border-track-300 text-track-900"
                          }`}
                        >
                          {bonus.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={bonus.image}
                              alt={bonus.shortLabel}
                              className="w-4 h-4 object-contain shrink-0"
                            />
                          ) : (
                            <Sparkles className="w-3 h-3 shrink-0" />
                          )}
                          {bonus.shortLabel}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 pl-[2.875rem]">
                      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="font-bold text-slate-900">
                          {Number(row.verified_km).toFixed(2)}{" "}
                          <span className="font-normal text-slate-500">
                            / {row.target_km} km
                          </span>
                          {bonus && (
                            <span className="ml-1.5 text-[10px] font-bold text-track-700">
                              (+{bonus.bonusKm.toFixed(2)} km)
                            </span>
                          )}
                        </span>
                        <span className="font-bold text-slate-700 shrink-0">{pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-paper-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            row.finisher_verified ? "bg-emerald-600" : "bg-track-600"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table layout */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-paper-50 border-b border-paper-200 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Rank</th>
                    <th className="py-3 px-4">Runner</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Verified KM</th>
                    <th className="py-3 px-4">Progress</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-100">
                  {visibleIndividual.map(({ row, displayRank }, idx) => {
                    const bonus = computeOverachieverBadge(
                      Number(row.verified_km),
                      Number(row.target_km),
                      Boolean(row.finisher_verified)
                    );
                    return (
                    <tr
                      key={`${safeDisplayName(row.display_name)}-${row.rank}-${idx}`}
                      className="hover:bg-paper-50/60"
                    >
                      <td className="py-3 px-4 font-display font-extrabold text-lg text-abyss tabular-nums">
                        #{displayRank}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {safeDisplayName(row.display_name)}
                          </span>
                          {row.club_name && !isPlaceholderClubName(row.club_name) && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-paper-100 border border-paper-200 text-[11px] font-semibold text-slate-600">
                              {row.club_name}
                            </span>
                          )}
                          {bonus?.shortLabel && (
                            <span
                              title={`${bonus.tier} · +${bonus.bonusKm.toFixed(2)} km bonus`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-extrabold whitespace-nowrap ${
                                bonus.tone === "gold"
                                  ? "bg-amber-50 border-amber-300 text-amber-900"
                                  : "bg-track-50 border-track-300 text-track-900"
                              }`}
                            >
                              {bonus.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={bonus.image}
                                  alt={bonus.shortLabel}
                                  className="w-5 h-5 object-contain shrink-0"
                                />
                              ) : (
                                <Sparkles className="w-3 h-3 shrink-0" />
                              )}
                              {bonus.shortLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {row.distance_label || row.category_name}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900 whitespace-nowrap">
                        <span className="whitespace-nowrap">
                          {Number(row.verified_km).toFixed(2)}{" "}
                          <span className="text-xs font-normal text-slate-500">
                            / {row.target_km} km
                          </span>
                        </span>
                        {bonus && (
                          <span className="block text-[10px] font-bold text-track-700 whitespace-nowrap">
                            +{bonus.bonusKm.toFixed(2)} km bonus
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-paper-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                row.finisher_verified ? "bg-emerald-600" : "bg-track-600"
                              }`}
                              style={{ width: `${Math.min(100, Number(row.progress_pct))}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold tabular-nums text-slate-700 w-10 text-right">
                            {Math.round(Number(row.progress_pct))}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {row.finisher_verified ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Finisher Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-paper-100 border border-paper-200 text-slate-700 text-xs font-semibold whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5" />
                            In Progress
                          </span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      )}
    </main>
  );
}
