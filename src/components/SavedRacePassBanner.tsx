"use client";

import { ArrowRight, QrCode, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  clearSavedPasses,
  getSavedPasses,
  type SavedRacePass
} from "@/lib/saved-passes";

interface SavedRacePassBannerProps {
  variant?: "home" | "lookup";
  onSelectCode?: (code: string) => void;
  refreshKey?: number;
}

export function SavedRacePassBanner({
  variant = "lookup",
  onSelectCode,
  refreshKey = 0
}: SavedRacePassBannerProps) {
  const [saved, setSaved] = useState<SavedRacePass[]>([]);

  useEffect(() => {
    setSaved(getSavedPasses());
  }, [refreshKey]);

  if (saved.length === 0) return null;

  const handleForget = () => {
    clearSavedPasses();
    setSaved([]);
  };

  if (variant === "home") {
    const latest = saved[0];
    return (
      <div className="bg-emerald-50 border-b border-emerald-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="font-bold text-emerald-950 shrink-0">
              My Saved Race Pass:
            </span>
            <span className="text-emerald-900 truncate">
              {latest.eventTitle}
              {latest.categoryName ? ` · ${latest.categoryName}` : ""}
            </span>
            <span className="hidden sm:inline font-mono text-xs font-bold text-emerald-800 bg-white border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
              {latest.code}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href={`/pass?code=${encodeURIComponent(latest.code)}`}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
            >
              Open Pass
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleForget}
              className="text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
            >
              Forget
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-emerald-700 shrink-0" />
          <p className="text-xs sm:text-sm font-bold text-emerald-950">
            My Saved Race {saved.length === 1 ? "Pass" : "Passes"}
          </p>
        </div>
        <button
          type="button"
          onClick={handleForget}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
        >
          <X className="w-3 h-3" />
          Forget / Switch Pass
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {saved.map((item) =>
          onSelectCode ? (
            <button
              key={item.code}
              type="button"
              onClick={() => onSelectCode(item.code)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-emerald-100/60 border border-emerald-200 text-left text-xs transition-colors"
            >
              <div>
                <span className="block font-bold text-slate-900">
                  {item.eventTitle}
                  {item.categoryName ? ` · ${item.categoryName}` : ""}
                </span>
                <span className="block font-mono text-[11px] text-emerald-800 font-semibold">
                  {item.code}
                </span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            </button>
          ) : (
            <Link
              key={item.code}
              href={`/pass?code=${encodeURIComponent(item.code)}`}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-emerald-100/60 border border-emerald-200 text-left text-xs transition-colors"
            >
              <div>
                <span className="block font-bold text-slate-900">
                  {item.eventTitle}
                  {item.categoryName ? ` · ${item.categoryName}` : ""}
                </span>
                <span className="block font-mono text-[11px] text-emerald-800 font-semibold">
                  {item.code}
                </span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            </Link>
          )
        )}
      </div>
    </div>
  );
}
