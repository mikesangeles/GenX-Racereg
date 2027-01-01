"use client";

import {
  Award,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Search,
  Sparkles,
  Trophy,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  EventWithConfig,
  VirtualLeaderboardRow,
  VirtualRunnerPublicDetail
} from "@/lib/types";
import { computeOverachieverBadge, isPlaceholderClubName } from "@/lib/virtual";
import {
  type ClubTitleLaneStanding,
  type VirtualClubDetailData,
  VirtualClubDetailModal
} from "./VirtualClubDetailModal";
import { VirtualCommunityPulse } from "./VirtualCommunityPulse";
import { VirtualRunnerDetailModal } from "./VirtualRunnerDetailModal";

interface VirtualLeaderboardClientProps {
  slug: string;
  event: EventWithConfig | null;
  rows: VirtualLeaderboardRow[];
}

type ClubSortTab = "total_km" | "avg_km" | "completion_pct";
type GenderFilter = "ALL" | "Male" | "Female";

interface ClubTabConfig {
  id: ClubSortTab;
  label: string;
  minMembers: number;
  titleLabel: string;
  emptyText: string;
}

const CLUB_TABS: ClubTabConfig[] = [
  {
    id: "total_km",
    label: "Total KM",
    minMembers: 3,
    titleLabel: "Top Distance Club",
    emptyText:
      "No clubs with 3+ members have logged approved runs yet — check back soon!"
  },
  {
    id: "avg_km",
    label: "Avg KM",
    minMembers: 3,
    titleLabel: "Pound-for-Pound Champion",
    emptyText:
      "No clubs with 3+ members have logged approved runs yet — check back soon!"
  },
  {
    id: "completion_pct",
    label: "Completion %",
    minMembers: 5,
    titleLabel: "100% Finisher Club",
    emptyText:
      "No clubs with 5+ members have logged approved runs yet — check back soon!"
  }
];

interface AggregatedClub {
  key: string;
  label: string;
  totalKm: number;
  avgKm: number;
  memberCount: number;
  finishersCount: number;
  completionPct: number;
  reachedAtMs: number | null;
}

interface RankedClub extends AggregatedClub {
  rank: number;
  isTied: boolean;
  rankLabel: string;
}

interface RankedIndividual {
  row: VirtualLeaderboardRow;
  rank: number;
  isTied: boolean;
  rankLabel: string;
  verifiedKm: number;
  reachedAtMs: number | null;
}

function safeDisplayName(raw: string): string {
  const trimmed = String(raw ?? "").trim();
  return trimmed || "Runner";
}

function normalizeClubWhitespace(raw: string): string {
  return String(raw ?? "").trim().replace(/\s+/g, " ");
}

function parseDistanceKm(label: string): number {
  const match = String(label ?? "").match(/(\d+(?:\.\d+)?)/);
  return match ? Number.parseFloat(match[1]) : Number.POSITIVE_INFINITY;
}

function parseTimestampMs(raw?: string | null): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
}

function isRunnerFinished(row: VirtualLeaderboardRow): boolean {
  if (row.finisher_verified) return true;
  const target = Number(row.target_km ?? 0);
  const verified = Number(row.verified_km ?? 0);
  return target > 0 && verified >= target;
}

function getRankBadgeClass(rank: number): string {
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

function assignCompetitionRanks<T>(
  items: T[],
  areTied: (a: T, b: T) => boolean
): Array<{ item: T; rank: number; isTied: boolean; rankLabel: string }> {
  const results: Array<{ item: T; rank: number; isTied: boolean }> = [];
  for (let i = 0; i < items.length; i += 1) {
    if (i > 0 && areTied(items[i - 1], items[i])) {
      results.push({ item: items[i], rank: results[i - 1].rank, isTied: true });
    } else {
      results.push({ item: items[i], rank: i + 1, isTied: false });
    }
  }
  const counts = new Map<number, number>();
  for (const r of results) {
    counts.set(r.rank, (counts.get(r.rank) ?? 0) + 1);
  }
  return results.map((r) => {
    const tied = (counts.get(r.rank) ?? 0) > 1;
    return {
      item: r.item,
      rank: r.rank,
      isTied: tied,
      rankLabel: tied ? `T${r.rank}` : `#${r.rank}`
    };
  });
}

function pickMostCommonCasing(variants: Map<string, number>): string {
  let best = "";
  let bestCount = -1;
  for (const [label, count] of variants.entries()) {
    if (count > bestCount || (count === bestCount && label.localeCompare(best) < 0)) {
      best = label;
      bestCount = count;
    }
  }
  return best;
}

function rankClubsForTab(
  clubs: AggregatedClub[],
  tabConfig: ClubTabConfig
): { rankedQualifyingClubs: RankedClub[]; belowMinClubs: AggregatedClub[] } {
  const qualifying = clubs.filter((c) => c.memberCount >= tabConfig.minMembers);
  const belowMin = clubs
    .filter((c) => c.memberCount < tabConfig.minMembers)
    .sort((a, b) => b.totalKm - a.totalKm || b.memberCount - a.memberCount);

  const getPrimary = (c: AggregatedClub): number => {
    if (tabConfig.id === "avg_km") return c.avgKm;
    if (tabConfig.id === "completion_pct") return c.completionPct;
    return c.totalKm;
  };

  const activeClubs = qualifying
    .filter((c) => c.totalKm > 0)
    .sort((a, b) => {
      const diffPrimary = getPrimary(b) - getPrimary(a);
      if (diffPrimary !== 0) return diffPrimary;
      if (tabConfig.id !== "total_km" && b.totalKm !== a.totalKm) {
        return b.totalKm - a.totalKm;
      }
      if (a.reachedAtMs !== null && b.reachedAtMs !== null && a.reachedAtMs !== b.reachedAtMs) {
        return a.reachedAtMs - b.reachedAtMs;
      }
      return a.label.localeCompare(b.label);
    });

  const rankedActive: RankedClub[] = assignCompetitionRanks(activeClubs, (a, b) => {
    if (getPrimary(a) !== getPrimary(b)) return false;
    if (tabConfig.id !== "total_km" && a.totalKm !== b.totalKm) return false;
    if (a.reachedAtMs !== null && b.reachedAtMs !== null && a.reachedAtMs !== b.reachedAtMs) {
      return false;
    }
    return true;
  }).map(({ item, rank, isTied, rankLabel }) => ({
    ...item,
    rank,
    isTied,
    rankLabel
  }));

  const zeroKmClubs: RankedClub[] = qualifying
    .filter((c) => c.totalKm <= 0)
    .sort(
      (a, b) =>
        b.memberCount - a.memberCount || a.label.localeCompare(b.label)
    )
    .map((item) => ({
      ...item,
      rank: 0,
      isTied: false,
      rankLabel: "—"
    }));

  return {
    rankedQualifyingClubs: [...rankedActive, ...zeroKmClubs],
    belowMinClubs: belowMin
  };
}

export function VirtualLeaderboardClient({
  slug,
  event,
  rows
}: VirtualLeaderboardClientProps) {
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedGender, setSelectedGender] = useState<GenderFilter>("ALL");
  const [viewMode, setViewMode] = useState<"individual" | "clubs">("individual");
  const [clubTab, setClubTab] = useState<ClubSortTab>("total_km");
  const [searchQuery, setSearchQuery] = useState("");
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [selectedRunner, setSelectedRunner] = useState<{
    row: VirtualLeaderboardRow;
    rank: number;
    rankLabel: string;
  } | null>(null);
  const [selectedClubKey, setSelectedClubKey] = useState<string | null>(null);
  const detailCacheRef = useRef<Map<string, VirtualRunnerPublicDetail>>(new Map());
  const [runnerDetail, setRunnerDetail] =
    useState<VirtualRunnerPublicDetail | null>(null);
  const [runnerDetailLoading, setRunnerDetailLoading] = useState(false);
  const [runnerDetailError, setRunnerDetailError] = useState("");

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 360);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleOpenRunner = async (
    row: VirtualLeaderboardRow,
    rank: number,
    rankLabel: string
  ) => {
    setSelectedRunner({ row, rank, rankLabel });
    setRunnerDetailError("");

    // When the leaderboard RPC already supplies the two summary integers,
    // display them immediately with zero extra database queries.
    if (
      typeof row.approved_run_count === "number" &&
      typeof row.current_streak === "number"
    ) {
      setRunnerDetail(null);
      setRunnerDetailLoading(false);
      return;
    }

    const bib = (row.bib_number ?? "").trim();
    if (!bib) {
      setRunnerDetail(null);
      setRunnerDetailLoading(false);
      return;
    }

    const cached = detailCacheRef.current.get(bib);
    if (cached) {
      setRunnerDetail(cached);
      setRunnerDetailLoading(false);
      return;
    }

    setRunnerDetail(null);
    setRunnerDetailLoading(true);
    try {
      const res = await fetch(
        `/api/virtual/leaderboard-runner?slug=${encodeURIComponent(slug)}&bib=${encodeURIComponent(bib)}`
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        runner?: VirtualRunnerPublicDetail;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.runner) {
        throw new Error(json?.error || "Could not load runner details.");
      }
      detailCacheRef.current.set(bib, json.runner);
      setRunnerDetail(json.runner);
    } catch (err) {
      setRunnerDetailError(
        err instanceof Error ? err.message : "Could not load runner details."
      );
    } finally {
      setRunnerDetailLoading(false);
    }
  };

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

  const hasGenderData = useMemo(
    () =>
      rows.some((r) => {
        const g = String(r.gender ?? "").trim().toLowerCase();
        return g === "male" || g === "female";
      }),
    [rows]
  );

  const filteredIndividuals = useMemo(() => {
    return rows.filter((r) => {
      if (
        selectedCategory !== "ALL" &&
        (r.distance_label || r.category_name) !== selectedCategory
      ) {
        return false;
      }
      if (selectedGender !== "ALL") {
        const g = String(r.gender ?? "").trim().toLowerCase();
        if (g !== selectedGender.toLowerCase()) return false;
      }
      return true;
    });
  }, [rows, selectedCategory, selectedGender]);

  const rankedIndividual = useMemo<RankedIndividual[]>(() => {
    const prepared = filteredIndividuals
      .map((row) => ({
        row,
        verifiedKm: Math.round(Number(row.verified_km ?? 0) * 100) / 100,
        reachedAtMs: parseTimestampMs(row.reached_km_at)
      }))
      .sort((a, b) => {
        if (b.verifiedKm !== a.verifiedKm) return b.verifiedKm - a.verifiedKm;
        if (a.reachedAtMs !== null && b.reachedAtMs !== null && a.reachedAtMs !== b.reachedAtMs) {
          return a.reachedAtMs - b.reachedAtMs;
        }
        return safeDisplayName(a.row.display_name).localeCompare(
          safeDisplayName(b.row.display_name)
        );
      });

    return assignCompetitionRanks(prepared, (a, b) => {
      if (a.verifiedKm !== b.verifiedKm) return false;
      if (a.reachedAtMs !== null && b.reachedAtMs !== null && a.reachedAtMs !== b.reachedAtMs) {
        return false;
      }
      return true;
    }).map(({ item, rank, isTied, rankLabel }) => ({
      row: item.row,
      verifiedKm: item.verifiedKm,
      reachedAtMs: item.reachedAtMs,
      rank,
      isTied,
      rankLabel
    }));
  }, [filteredIndividuals]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleIndividual = useMemo(() => {
    if (!normalizedQuery) return rankedIndividual;
    return rankedIndividual.filter(({ row }) => {
      const name = safeDisplayName(row.display_name).toLowerCase();
      const club = String(row.club_name ?? "").toLowerCase();
      return name.includes(normalizedQuery) || club.includes(normalizedQuery);
    });
  }, [rankedIndividual, normalizedQuery]);

  // Club aggregations across all approved event members (case-insensitive, most common casing)
  const allClubs = useMemo<AggregatedClub[]>(() => {
    const map = new Map<
      string,
      {
        variants: Map<string, number>;
        totalKm: number;
        memberCount: number;
        finishersCount: number;
        reachedAtMs: number | null;
      }
    >();

    for (const r of rows) {
      const cleaned = normalizeClubWhitespace(r.club_name ?? "");
      if (!cleaned || isPlaceholderClubName(cleaned)) continue;
      const key = cleaned.toLowerCase();
      const existing = map.get(key) ?? {
        variants: new Map<string, number>(),
        totalKm: 0,
        memberCount: 0,
        finishersCount: 0,
        reachedAtMs: null
      };
      existing.variants.set(cleaned, (existing.variants.get(cleaned) ?? 0) + 1);
      const km = Math.max(0, Number(r.verified_km ?? 0));
      existing.totalKm += km;
      existing.memberCount += 1;
      if (isRunnerFinished(r)) existing.finishersCount += 1;

      const ts = parseTimestampMs(r.reached_km_at);
      if (ts !== null && (existing.reachedAtMs === null || ts > existing.reachedAtMs)) {
        existing.reachedAtMs = ts;
      }
      map.set(key, existing);
    }

    return Array.from(map.entries()).map(([key, entry]) => {
      const totalKm = Math.round(entry.totalKm * 100) / 100;
      const avgKm =
        entry.memberCount > 0
          ? Math.round((totalKm / entry.memberCount) * 10) / 10
          : 0;
      const completionPct =
        entry.memberCount > 0
          ? Math.round((entry.finishersCount / entry.memberCount) * 1000) / 10
          : 0;
      return {
        key,
        label: pickMostCommonCasing(entry.variants),
        totalKm,
        avgKm,
        memberCount: entry.memberCount,
        finishersCount: entry.finishersCount,
        completionPct,
        reachedAtMs: entry.reachedAtMs
      };
    });
  }, [rows]);

  const activeClubTabConfig =
    CLUB_TABS.find((t) => t.id === clubTab) ?? CLUB_TABS[0];

  const clubRankingsByTab = useMemo(() => {
    const map: Record<
      ClubSortTab,
      { rankedQualifyingClubs: RankedClub[]; belowMinClubs: AggregatedClub[] }
    > = {
      total_km: rankClubsForTab(allClubs, CLUB_TABS[0]),
      avg_km: rankClubsForTab(allClubs, CLUB_TABS[1]),
      completion_pct: rankClubsForTab(allClubs, CLUB_TABS[2])
    };
    return map;
  }, [allClubs]);

  const { rankedQualifyingClubs, belowMinClubs } = clubRankingsByTab[clubTab];

  const selectedClubDetail = useMemo<VirtualClubDetailData | null>(() => {
    if (!selectedClubKey) return null;
    const club = allClubs.find((c) => c.key === selectedClubKey);
    if (!club) return null;

    const standings: ClubTitleLaneStanding[] = CLUB_TABS.map((tab) => {
      const eligible = club.memberCount >= tab.minMembers;
      const neededMembers = Math.max(0, tab.minMembers - club.memberCount);
      const ranked = clubRankingsByTab[tab.id].rankedQualifyingClubs.find(
        (c) => c.key === club.key
      );
      const metricValue =
        tab.id === "avg_km"
          ? `${club.avgKm.toFixed(1)} km`
          : tab.id === "completion_pct"
            ? `${club.completionPct.toFixed(0)}%`
            : `${club.totalKm.toFixed(1)} km`;

      return {
        id: tab.id,
        label: tab.label,
        titleLabel: tab.titleLabel,
        minMembers: tab.minMembers,
        eligible,
        neededMembers,
        rank: eligible && ranked ? ranked.rank : 0,
        rankLabel: eligible && ranked ? ranked.rankLabel : "—",
        metricValue
      };
    });

    const topContributors = rows
      .filter((r) => {
        const cleaned = normalizeClubWhitespace(r.club_name ?? "");
        return (
          cleaned &&
          !isPlaceholderClubName(cleaned) &&
          cleaned.toLowerCase() === club.key &&
          Number(r.verified_km ?? 0) > 0
        );
      })
      .map((r) => ({
        displayName: safeDisplayName(r.display_name),
        categoryLabel: r.distance_label || r.category_name,
        verifiedKm: Math.round(Math.max(0, Number(r.verified_km ?? 0)) * 100) / 100
      }))
      .sort(
        (a, b) =>
          b.verifiedKm - a.verifiedKm ||
          a.displayName.localeCompare(b.displayName)
      )
      .slice(0, 5);

    return {
      key: club.key,
      label: club.label,
      memberCount: club.memberCount,
      totalKm: club.totalKm,
      avgKm: club.avgKm,
      finishersCount: club.finishersCount,
      completionPct: club.completionPct,
      standings,
      topContributors
    };
  }, [selectedClubKey, allClubs, clubRankingsByTab, rows]);

  const visibleClubs = useMemo(() => {
    if (!normalizedQuery) return rankedQualifyingClubs;
    return rankedQualifyingClubs.filter((club) =>
      club.label.toLowerCase().includes(normalizedQuery)
    );
  }, [rankedQualifyingClubs, normalizedQuery]);

  const visibleBelowMin = useMemo(() => {
    if (!normalizedQuery) return belowMinClubs;
    return belowMinClubs.filter((club) =>
      club.label.toLowerCase().includes(normalizedQuery)
    );
  }, [belowMinClubs, normalizedQuery]);

  const renderClubPrimaryMetric = (club: AggregatedClub) => {
    if (clubTab === "avg_km") {
      return {
        value: `${club.avgKm.toFixed(1)} km`,
        caption: "Avg / member"
      };
    }
    if (clubTab === "completion_pct") {
      return {
        value: `${club.completionPct.toFixed(0)}%`,
        caption: "Completed"
      };
    }
    return {
      value: `${club.totalKm.toFixed(1)} km`,
      caption: "Total Approved"
    };
  };

  const renderClubSecondaryMeta = (club: AggregatedClub) => {
    const memberLabel = club.memberCount === 1 ? "runner" : "runners";
    if (clubTab === "avg_km") {
      return `${club.memberCount} ${memberLabel} • ${club.totalKm.toFixed(1)} km total`;
    }
    if (clubTab === "completion_pct") {
      return `${club.finishersCount}/${club.memberCount} finished • ${club.totalKm.toFixed(1)} km`;
    }
    return `${club.memberCount} ${memberLabel} • ${club.avgKm.toFixed(1)} km avg`;
  };

  return (
    <main className="w-full max-w-4xl mx-auto px-3.5 sm:px-6 py-5 sm:py-10 space-y-4 sm:space-y-5 overflow-x-hidden">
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

      <section className="rounded-2xl bg-abyss text-white p-4 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-track-700/30">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-300/35 text-cyan-200 text-[11px] font-extrabold uppercase tracking-wide mb-2">
            <Trophy className="w-3.5 h-3.5 shrink-0 text-amber-300" />
            Virtual Run Leaderboard
          </span>
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight break-words">
            {event?.title ?? "Virtual Challenge Leaderboard"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            No contact details, emails, or addresses are ever shown publicly.
          </p>
        </div>
        <div className="rounded-xl bg-white/10 border border-cyan-300/20 px-4 py-2.5 sm:py-3 text-center shrink-0 tabular-nums self-start sm:self-auto">
          <p className="text-[11px] uppercase tracking-wider text-slate-300">
            Finishers
          </p>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-cyan-300">
            {rows.filter((r) => isRunnerFinished(r)).length}
          </p>
        </div>
      </section>

      <VirtualCommunityPulse slug={slug} />

      {/* 1. Top 2-option View Switch + Provisional single-line note */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex p-1 rounded-xl bg-abyss border border-track-700/35 shadow-sm">
          <button
            type="button"
            onClick={() => setViewMode("individual")}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-bold transition-colors text-center ${
              viewMode === "individual"
                ? "bg-cyan-400/20 text-cyan-200 border border-cyan-300/40"
                : "text-slate-300 hover:text-white border border-transparent"
            }`}
          >
            Individuals
          </button>
          <button
            type="button"
            onClick={() => setViewMode("clubs")}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-lg text-sm font-bold transition-colors ${
              viewMode === "clubs"
                ? "bg-cyan-400/20 text-cyan-200 border border-cyan-300/40"
                : "text-slate-300 hover:text-white border border-transparent"
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            Clubs
          </button>
        </div>
        <p className="text-[11px] sm:text-xs font-medium text-slate-500 text-center sm:text-left">
          Provisional until audited &bull; Approved runs only &bull; Updated live
        </p>
      </div>

      {/* View-specific filter / title-tab pill row */}
      {viewMode === "clubs" ? (
        <div className="space-y-1.5">
          <div className="flex flex-nowrap overflow-x-auto gap-2 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CLUB_TABS.map((tab) => {
              const active = clubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setClubTab(tab.id)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? "bg-abyss text-cyan-200 border border-cyan-400/50 shadow-sm"
                      : "bg-white border border-paper-200 text-slate-700 hover:bg-paper-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-600">
            Min. {activeClubTabConfig.minMembers} registered members &bull; Official Title:{" "}
            <strong className="text-abyss">{activeClubTabConfig.titleLabel}</strong>
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {categories.length > 1 && (
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={`min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  selectedCategory === "ALL"
                    ? "bg-abyss text-cyan-200 border border-cyan-400/40"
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
                  className={`min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? "bg-abyss text-cyan-200 border border-cyan-400/40"
                      : "bg-white border border-paper-200 text-slate-700 hover:bg-paper-100"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
          {hasGenderData && (
            <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex gap-1 p-1 rounded-xl bg-white border border-paper-200 shadow-sm">
              {(["ALL", "Male", "Female"] as GenderFilter[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGender(g)}
                  className={`min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors text-center ${
                    selectedGender === g
                      ? "bg-track-700 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 hover:bg-paper-50"
                  }`}
                >
                  {g === "ALL" ? "All Genders" : g}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            viewMode === "clubs"
              ? "Search club / team name..."
              : "Search runner or club name..."
          }
          aria-label={
            viewMode === "clubs"
              ? "Search club or team name"
              : "Search runner or club name"
          }
          className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl bg-white border border-paper-200 shadow-sm text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-track-400/50 focus:border-track-500"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-paper-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* CLUBS VIEW */}
      {viewMode === "clubs" ? (
        <div className="space-y-3">
          <section className="rounded-2xl bg-white border border-paper-200 overflow-hidden shadow-sm">
            {visibleClubs.length === 0 ? (
              <div className="p-8 sm:p-10 text-center space-y-2">
                <Users className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">
                  {normalizedQuery
                    ? `No qualifying clubs match "${searchQuery.trim()}".`
                    : activeClubTabConfig.emptyText}
                </p>
                {normalizedQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-xs font-bold text-track-700 hover:underline"
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-paper-100">
                {visibleClubs.map((club) => {
                  const primary = renderClubPrimaryMetric(club);
                  const isUnranked = club.rank === 0;
                  return (
                    <li
                      key={club.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedClubKey(club.key)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedClubKey(club.key);
                        }
                      }}
                      className="px-3.5 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-2.5 min-w-0 cursor-pointer hover:bg-paper-50 active:bg-paper-100/80 transition-colors focus:outline-none focus:bg-track-50/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`inline-flex items-center justify-center min-w-[2.5rem] h-9 px-2 rounded-lg font-display font-extrabold text-sm tabular-nums shrink-0 ${
                            isUnranked
                              ? "bg-paper-100 border border-paper-200 text-slate-400"
                              : getRankBadgeClass(club.rank)
                          }`}
                        >
                          {club.rankLabel}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-slate-900 text-sm sm:text-base leading-snug truncate">
                            {club.label}
                          </p>
                          <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums mt-0.5 truncate">
                            {renderClubSecondaryMeta(club)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums pl-1">
                        <p
                          className={`font-display font-extrabold text-lg sm:text-xl whitespace-nowrap leading-none ${
                            isUnranked ? "text-slate-400" : "text-track-700"
                          }`}
                        >
                          {primary.value}
                        </p>
                        <p className="text-[10px] uppercase tracking-wide text-slate-400 font-bold whitespace-nowrap mt-1">
                          {primary.caption}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {visibleBelowMin.length > 0 && (
            <details className="group rounded-2xl bg-white border border-paper-200 overflow-hidden shadow-sm">
              <summary className="flex items-center justify-between gap-2 px-4 py-3 min-h-[44px] cursor-pointer select-none list-none text-xs font-bold text-slate-600 hover:bg-paper-50 [&::-webkit-details-marker]:hidden">
                <span>
                  Below min. size ({visibleBelowMin.length}) &bull; Needs {activeClubTabConfig.minMembers}+ members to qualify
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="divide-y divide-paper-100 border-t border-paper-100">
                {visibleBelowMin.map((club) => {
                  const primary = renderClubPrimaryMetric(club);
                  return (
                    <li
                      key={club.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedClubKey(club.key)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedClubKey(club.key);
                        }
                      }}
                      className="px-3.5 py-2.5 sm:px-5 flex items-center justify-between gap-2.5 min-w-0 opacity-85 cursor-pointer hover:bg-paper-50 active:bg-paper-100/80 transition-colors focus:outline-none focus:bg-track-50/60"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-800 text-sm truncate">
                          {club.label}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums truncate">
                          {renderClubSecondaryMeta(club)}
                        </p>
                      </div>
                      <p className="font-display font-bold text-sm text-slate-600 whitespace-nowrap shrink-0 tabular-nums">
                        {primary.value}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </div>
      ) : (
        /* INDIVIDUALS VIEW */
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
                  Once organizers approve submitted proof screenshots, runners appear here automatically.
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Mobile & small-tablet compact card layout — zero horizontal scroll at 375px */}
              <ul className="md:hidden divide-y divide-paper-100">
                {visibleIndividual.map(({ row, rank, rankLabel, verifiedKm }, idx) => {
                  const pct = Math.min(100, Math.round(Number(row.progress_pct ?? 0)));
                  const activeDays =
                    typeof row.active_days === "number" ? row.active_days : null;
                  const bonus = computeOverachieverBadge(
                    verifiedKm,
                    Number(row.target_km),
                    isRunnerFinished(row)
                  );
                  const clubText =
                    row.club_name && !isPlaceholderClubName(row.club_name)
                      ? normalizeClubWhitespace(row.club_name)
                      : "";
                  return (
                    <li
                      key={`m-${safeDisplayName(row.display_name)}-${rank}-${idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenRunner(row, rank, rankLabel)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleOpenRunner(row, rank, rankLabel);
                        }
                      }}
                      className="px-3.5 py-3 flex items-center justify-between gap-2.5 min-w-0 cursor-pointer hover:bg-paper-50 active:bg-paper-100/80 transition-colors focus:outline-none focus:bg-track-50/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`inline-flex items-center justify-center min-w-[2.5rem] h-9 px-1.5 rounded-lg font-display font-extrabold text-sm tabular-nums shrink-0 ${getRankBadgeClass(rank)}`}
                        >
                          {rankLabel}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="font-bold text-slate-900 text-sm leading-snug truncate">
                              {safeDisplayName(row.display_name)}
                            </p>
                            {bonus?.shortLabel && (
                              <span
                                title={`${bonus.tier} · +${bonus.bonusKm.toFixed(2)} km bonus`}
                                className="inline-flex items-center shrink-0"
                              >
                                {bonus.image ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={bonus.image}
                                    alt={bonus.shortLabel}
                                    className="w-4 h-4 object-contain"
                                  />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                )}
                              </span>
                            )}
                          </div>
                          {clubText && (
                            <p className="text-[11px] font-semibold text-slate-600 truncate leading-tight mt-0.5">
                              {clubText}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                            {pct}% goal
                            {activeDays !== null
                              ? ` • ${activeDays} active ${activeDays === 1 ? "day" : "days"}`
                              : ` • ${row.distance_label || row.category_name}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums pl-1">
                        <p className="font-display font-extrabold text-base text-abyss whitespace-nowrap leading-none">
                          {verifiedKm.toFixed(2)} km
                        </p>
                        <p className="text-[10px] font-semibold text-slate-400 whitespace-nowrap mt-1">
                          {row.distance_label || row.category_name}
                        </p>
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
                      <th className="py-3 px-4 text-right">Approved KM</th>
                      <th className="py-3 px-4">Goal Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-100">
                    {visibleIndividual.map(({ row, rank, rankLabel, verifiedKm }, idx) => {
                      const pct = Math.min(100, Math.round(Number(row.progress_pct ?? 0)));
                      const activeDays =
                        typeof row.active_days === "number" ? row.active_days : null;
                      const finished = isRunnerFinished(row);
                      const bonus = computeOverachieverBadge(
                        verifiedKm,
                        Number(row.target_km),
                        finished
                      );
                      const clubText =
                        row.club_name && !isPlaceholderClubName(row.club_name)
                          ? normalizeClubWhitespace(row.club_name)
                          : "";
                      return (
                        <tr
                          key={`${safeDisplayName(row.display_name)}-${rank}-${idx}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleOpenRunner(row, rank, rankLabel)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleOpenRunner(row, rank, rankLabel);
                            }
                          }}
                          className="cursor-pointer hover:bg-paper-50/80 active:bg-paper-100/60 transition-colors focus:outline-none focus:bg-track-50/60"
                        >
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center justify-center min-w-[2.5rem] h-8 px-2 rounded-lg font-display font-extrabold text-sm tabular-nums ${getRankBadgeClass(rank)}`}
                            >
                              {rankLabel}
                            </span>
                          </td>
                          <td className="py-3 px-4 max-w-[320px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-bold text-slate-900 truncate">
                                {safeDisplayName(row.display_name)}
                              </span>
                              {bonus?.shortLabel && (
                                <span
                                  title={`${bonus.tier} · +${bonus.bonusKm.toFixed(2)} km bonus`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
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
                            {clubText && (
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {clubText}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {row.distance_label || row.category_name}
                          </td>
                          <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900 whitespace-nowrap">
                            <span>{verifiedKm.toFixed(2)} km</span>
                            <span className="block text-[11px] font-normal text-slate-500">
                              / {row.target_km} km
                              {activeDays !== null
                                ? ` • ${activeDays} ${activeDays === 1 ? "day" : "days"}`
                                : ""}
                            </span>
                          </td>
                          <td className="py-3 px-4 min-w-[160px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 rounded-full bg-paper-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    finished ? "bg-emerald-600" : "bg-track-600"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-xs font-bold tabular-nums text-slate-700 w-10 text-right">
                                {pct}%
                              </span>
                            </div>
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

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-40 min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold shadow-lg border border-cyan-300/35 transition-colors"
        >
          <ArrowUp className="w-4 h-4 text-cyan-300 shrink-0" />
          Top
        </button>
      )}

      <VirtualRunnerDetailModal
        open={Boolean(selectedRunner)}
        onClose={() => setSelectedRunner(null)}
        row={selectedRunner?.row ?? null}
        rank={selectedRunner?.rank ?? 0}
        rankLabel={selectedRunner?.rankLabel ?? "—"}
        detail={runnerDetail}
        loading={runnerDetailLoading}
        error={runnerDetailError}
      />

      <VirtualClubDetailModal
        open={Boolean(selectedClubDetail)}
        onClose={() => setSelectedClubKey(null)}
        club={selectedClubDetail}
      />
    </main>
  );
}
