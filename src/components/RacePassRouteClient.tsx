"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getRacePassByCode } from "@/lib/data-service";
import type { RacePassRecord } from "@/lib/types";
import { RacePassCard } from "./RacePassCard";

interface RacePassRouteClientProps {
  slug: string;
  code: string;
  initialPass: RacePassRecord | null;
}

export function RacePassRouteClient({
  slug,
  code,
  initialPass
}: RacePassRouteClientProps) {
  const [pass, setPass] = useState<RacePassRecord | null>(initialPass);
  const [loading, setLoading] = useState(!initialPass);
  const [refreshing, setRefreshing] = useState(false);

  const loadPass = async () => {
    setRefreshing(true);
    try {
      const fresh = await getRacePassByCode(code, slug);
      setPass(fresh);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPass();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, code]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto w-full px-4 py-16 text-center text-slate-600">
        Loading QR Race Pass...
      </div>
    );
  }

  if (!pass) {
    return (
      <div className="max-w-xl mx-auto w-full px-4 py-16 text-center space-y-4">
        <h1 className="font-display font-bold text-3xl text-slate-900">
          Race Pass not found
        </h1>
        <p className="text-base text-slate-600">
          We could not find registration code <span className="font-bold">{code}</span> for this event.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href={`/r/${slug}`}
            className="px-4 py-2 rounded-xl bg-abyss text-white text-sm font-semibold"
          >
            Back to event page
          </Link>
          <Link
            href="/pass"
            className="px-4 py-2 rounded-xl bg-paper-200 text-slate-800 text-sm font-semibold"
          >
            Search all races
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-3xl text-slate-900">
            Official QR Race Pass
          </h1>
          <p className="text-sm text-slate-600">
            Show this screen at the Race-Kit Claiming booth.
          </p>
        </div>
        <button
          type="button"
          onClick={loadPass}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-paper-200 hover:border-slate-300 text-sm font-semibold text-slate-800 transition-colors duration-150"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh status
        </button>
      </div>

      <RacePassCard pass={pass} />
    </div>
  );
}
