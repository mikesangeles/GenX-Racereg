"use client";

import { Download, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getEventBySlug } from "@/lib/data-service";
import { formatEventDate } from "@/lib/format";
import { listEventResults, type EventResultRow } from "@/lib/results";
import type { EventWithConfig } from "@/lib/types";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function drawFinisherCard(event: EventWithConfig, row: EventResultRow) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 0, 1350);
  grad.addColorStop(0, "#0b1d26");
  grad.addColorStop(1, "#123c3a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1350);

  ctx.fillStyle = "#4ade80";
  ctx.fillRect(60, 60, 960, 8);
  ctx.fillRect(60, 1282, 960, 8);

  ctx.textAlign = "center";
  const fit = (text: string, maxWidth: number, size: number, weight = "800") => {
    let px = size;
    do {
      ctx.font = `${weight} ${px}px sans-serif`;
      px -= 2;
    } while (ctx.measureText(text).width > maxWidth && px > 20);
  };

  ctx.fillStyle = "#4ade80";
  ctx.font = "700 40px sans-serif";
  ctx.fillText("OFFICIAL FINISHER", 540, 170);

  ctx.fillStyle = "#ffffff";
  fit(event.title, 900, 64);
  ctx.fillText(event.title, 540, 260);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 34px sans-serif";
  ctx.fillText(`${formatEventDate(event.event_date)} | ${event.city}`, 540, 320);

  ctx.fillStyle = "#ffffff";
  fit(row.runner_name, 940, 96);
  ctx.fillText(row.runner_name, 540, 560);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 40px sans-serif";
  ctx.fillText([row.category, row.bib ? `Bib ${row.bib}` : ""].filter(Boolean).join("  |  "), 540, 630);

  ctx.fillStyle = "#4ade80";
  ctx.font = "800 190px sans-serif";
  ctx.fillText(row.finish_time, 540, 850);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 36px sans-serif";
  ctx.fillText("FINISH TIME", 540, 910);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 64px sans-serif";
  ctx.fillText(`${ordinal(row.overall_rank)} Overall`, 540, 1040);
  if (row.category) {
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 44px sans-serif";
    ctx.fillText(`${ordinal(row.category_rank)} in ${row.category}`, 540, 1105);
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "500 28px sans-serif";
  ctx.fillText("GenX-Racereg by GEN-X RUNNING", 540, 1240);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finisher-${row.runner_name.replace(/\s+/g, "-").toLowerCase()}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }, "image/png");
}

export function ResultsClient({
  slug,
  initialEvent
}: {
  slug: string;
  initialEvent: EventWithConfig | null;
}) {
  const [event, setEvent] = useState<EventWithConfig | null>(initialEvent);
  const [rows, setRows] = useState<EventResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ev = initialEvent ?? (await getEventBySlug(slug));
        if (cancelled) return;
        setEvent(ev);
        if (ev) {
          const data = await listEventResults(ev.id);
          if (!cancelled) setRows(data);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load results.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, initialEvent]);

  const categories = useMemo(
    () => Array.from(new Set(rows.map((r) => r.category).filter(Boolean))),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (category !== "all" && r.category !== category) return false;
      if (!q) return true;
      return r.runner_name.toLowerCase().includes(q) || r.bib.toLowerCase() === q;
    });
  }, [rows, query, category]);

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-5">
      <Link href={`/r/${slug}`} className="text-sm font-semibold text-track-700 hover:underline">
        Back to event page
      </Link>
      <div>
        <h1 className="font-display font-bold text-3xl text-slate-900">
          {event ? event.title : "Race Results"}
        </h1>
        {event && (
          <p className="text-sm text-slate-600 mt-1">
            {formatEventDate(event.event_date)} | {event.venue}, {event.city}
          </p>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-slate-600">Loading results...</p>
      ) : error ? (
        <p className="text-sm text-rose-700">{error}</p>
      ) : !event ? (
        <p className="text-sm text-slate-600">Race not found.</p>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl bg-white border border-paper-200 p-6 text-sm text-slate-700">
          Results are not published yet. Please check back after the race.
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search your name or bib number"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            {categories.length > 1 && (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-paper-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-paper-200">
                  <th className="px-3 py-2.5">Rank</th>
                  <th className="px-3 py-2.5">Runner</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Time</th>
                  <th className="px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 500).map((r) => (
                  <tr key={`${r.overall_rank}-${r.runner_name}`} className="border-b border-paper-100 last:border-0">
                    <td className="px-3 py-2.5 font-semibold tabular-nums">{r.overall_rank}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-medium text-slate-900">{r.runner_name}</span>
                      {r.bib && <span className="text-xs text-slate-500 ml-2">#{r.bib}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {r.category}
                      {r.category && <span className="text-xs text-slate-500 ml-1">({r.category_rank})</span>}
                    </td>
                    <td className="px-3 py-2.5 font-semibold tabular-nums">{r.finish_time}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => drawFinisherCard(event, r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-xs font-semibold text-slate-800 transition-colors duration-150"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Finisher card
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                      No runners match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
