"use client";

import { Download, Trash2, Trophy, Upload } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  parseResultsCsv,
  listEventResults,
  replaceEventResults,
  RESULTS_CSV_TEMPLATE,
  type ParsedResults
} from "@/lib/results";
import type { EventWithConfig } from "@/lib/types";

export function ResultsManager({ event }: { event: EventWithConfig }) {
  const [count, setCount] = useState<number | null>(null);
  const [preview, setPreview] = useState<ParsedResults | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const rows = await listEventResults(event.id);
      setCount(rows.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load results.");
    }
  }, [event.id]);

  useEffect(() => {
    setPreview(null);
    setMessage("");
    setError("");
    refresh();
  }, [refresh]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setMessage("");
    const text = await file.text();
    const parsed = parseResultsCsv(text);
    if (parsed.error) {
      setPreview(null);
      setError(parsed.error);
      return;
    }
    setPreview(parsed);
  };

  const publish = async () => {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      await replaceEventResults(event.id, preview.rows);
      setMessage(`Published ${preview.rows.length} finishers.`);
      setPreview(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish results.");
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    if (!window.confirm("Remove all published results for this event?")) return;
    setBusy(true);
    setError("");
    try {
      await replaceEventResults(event.id, []);
      setMessage("Results removed.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove results.");
    } finally {
      setBusy(false);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([RESULTS_CSV_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "results-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-track-700" />
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">Race Results</h3>
            <p className="text-xs text-slate-500">
              Upload a CSV after the race. Ranks are computed automatically and runners get a shareable
              finisher card.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-slate-700">
          {count === null ? "..." : count > 0 ? `${count} finishers published` : "No results yet"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-bold cursor-pointer transition-colors duration-150">
          <Upload className="w-3.5 h-3.5" />
          Upload results CSV
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="sr-only" />
        </label>
        <button
          type="button"
          onClick={downloadTemplate}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
        >
          <Download className="w-3.5 h-3.5" />
          CSV template
        </button>
        {count !== null && count > 0 && (
          <>
            <Link
              href={`/r/${event.slug}/results`}
              target="_blank"
              className="px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
            >
              View public results
            </Link>
            <button
              type="button"
              onClick={clearAll}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove results
            </button>
          </>
        )}
      </div>

      {preview && (
        <div className="rounded-xl bg-paper-50 border border-paper-200 p-3 space-y-2">
          <p className="text-sm text-slate-800">
            Ready to publish <strong>{preview.rows.length}</strong> finishers
            {preview.skipped > 0 ? ` (${preview.skipped} rows skipped: missing name or invalid time)` : ""}.
            This replaces any existing results.
          </p>
          <p className="text-xs text-slate-600">
            Top 3:{" "}
            {preview.rows
              .slice(0, 3)
              .map((r) => `${r.overall_rank}. ${r.runner_name} ${r.finish_time}`)
              .join("  |  ")}
          </p>
          <button
            type="button"
            onClick={publish}
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-900 text-white text-xs font-bold transition-colors duration-150 disabled:opacity-50"
          >
            {busy ? "Publishing..." : "Publish results"}
          </button>
        </div>
      )}

      {message && <p className="text-sm font-medium text-emerald-700">{message}</p>}
      {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
    </div>
  );
}
