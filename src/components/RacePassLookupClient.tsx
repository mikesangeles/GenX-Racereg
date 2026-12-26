"use client";

import { Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { lookupRacePasses } from "@/lib/data-service";
import { saveRacePass } from "@/lib/saved-passes";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { RacePassRecord } from "@/lib/types";
import { RacePassCard } from "./RacePassCard";
import { SavedRacePassBanner } from "./SavedRacePassBanner";

function LookupInner() {
  const searchParams = useSearchParams();
  const initialQuery =
    searchParams.get("code") || searchParams.get("q") || "";
  const isDemoMode = !isSupabaseConfigured();

  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<RacePassRecord[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedRefreshKey, setSavedRefreshKey] = useState(0);

  const runSearch = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setError("");
    setLoading(true);
    try {
      const hits = await lookupRacePasses(clean);
      setResults(hits);
      let didSave = false;
      for (const hit of hits) {
        if (!hit.is_masked && hit.registration_code) {
          saveRacePass(hit);
          didSave = true;
        }
      }
      if (didSave) {
        setSavedRefreshKey((k) => k + 1);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not look up race pass."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      runSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display font-extrabold text-4xl sm:text-5xl text-slate-900 tracking-tight">
          QR Race Pass Lookup
        </h1>
        <p className="text-base text-slate-600">
          No runner login needed. Check GCash approval status, bib assignment, and your claiming QR code using your registration code, email, mobile number, or GCash reference number.
        </p>
      </div>

      <SavedRacePassBanner
        variant="lookup"
        refreshKey={savedRefreshKey}
        onSelectCode={(code) => {
          setQuery(code);
          runSearch(code);
        }}
      />

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5 flex flex-col sm:flex-row gap-3 shadow-sm"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            spellCheck={false}
            placeholder={
              isDemoMode
                ? "Try GENX-9P3R8V, email, mobile, or GCash ref #"
                : "Registration code, email, mobile, or GCash ref #"
            }
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-track-600"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-60 shrink-0"
        >
          {loading ? "Looking up..." : "Find Race Pass"}
        </button>
      </form>

      {isDemoMode && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span>Sample codes to test:</span>
          {["GENX-9P3R8V", "GENX-6D9X3L", "GENX-7K4M2P"].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                runSearch(sample);
              }}
              className="px-2.5 py-1 rounded-lg bg-white border border-paper-200 hover:border-track-600 font-semibold text-slate-800 tabular-nums transition-colors duration-150"
            >
              {sample}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {results && results.length === 0 && (
        <div className="rounded-2xl bg-white border border-paper-200 p-8 text-center text-sm text-slate-600">
          No matching Race Pass found for <span className="font-bold">{query}</span>.
        </div>
      )}

      <div className="space-y-6">
        {results?.map((pass) => (
          <RacePassCard key={pass.id} pass={pass} />
        ))}
      </div>
    </div>
  );
}

export function RacePassLookupClient() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto px-4 py-12 text-center text-slate-600">
          Loading Race Pass lookup...
        </div>
      }
    >
      <LookupInner />
    </Suspense>
  );
}
