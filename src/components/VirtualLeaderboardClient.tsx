"use client";

import { ArrowLeft, Award, CheckCircle2, Clock, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { EventWithConfig, VirtualLeaderboardRow } from "@/lib/types";

interface VirtualLeaderboardClientProps {
  slug: string;
  event: EventWithConfig | null;
  rows: VirtualLeaderboardRow[];
}

export function VirtualLeaderboardClient({
  slug,
  event,
  rows
}: VirtualLeaderboardClientProps) {
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.distance_label || r.category_name) {
        set.add(r.distance_label || r.category_name);
      }
    }
    return Array.from(set);
  }, [rows]);

  const filtered = useMemo(() => {
    if (selectedCategory === "ALL") return rows;
    return rows.filter(
      (r) => (r.distance_label || r.category_name) === selectedCategory
    );
  }, [rows, selectedCategory]);

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/r/${slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-abyss"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Event
        </Link>
        <Link
          href="/pass"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-track-700 hover:text-abyss"
        >
          Submit Run / Check Pass &rarr;
        </Link>
      </div>

      <section className="rounded-2xl bg-abyss text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-300/40 text-indigo-100 text-[11px] font-extrabold uppercase tracking-wide mb-2">
            <Trophy className="w-3.5 h-3.5" />
            Virtual Run Leaderboard
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight">
            {event?.title ?? "Virtual Challenge Leaderboard"}
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Verified cumulative kilometers only. Zero personal info shown (RA 10173 compliant).
          </p>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-center shrink-0 tabular-nums">
          <p className="text-[11px] uppercase tracking-wider text-slate-300">
            Finishers
          </p>
          <p className="font-display font-extrabold text-3xl text-track-300">
            {rows.filter((r) => r.finisher_verified).length}
          </p>
        </div>
      </section>

      {categories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              selectedCategory === "ALL"
                ? "bg-abyss text-white"
                : "bg-white border border-paper-200 text-slate-700 hover:bg-paper-100"
            }`}
          >
            All Categories ({rows.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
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

      <section className="rounded-2xl bg-white border border-paper-200 overflow-hidden shadow-sm">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Award className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              No verified runs logged yet.
            </p>
            <p className="text-xs text-slate-500">
              Once organizers verify submitted proof screenshots, runners appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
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
                {filtered.map((row, idx) => (
                  <tr key={`${row.display_name}-${row.rank}-${idx}`} className="hover:bg-paper-50/60">
                    <td className="py-3 px-4 font-display font-extrabold text-lg text-abyss tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {row.display_name}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {row.distance_label || row.category_name}
                    </td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">
                      {Number(row.verified_km).toFixed(2)}{" "}
                      <span className="text-xs font-normal text-slate-500">
                        / {row.target_km} km
                      </span>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
