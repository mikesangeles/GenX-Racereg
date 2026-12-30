"use client";

import { Activity, Users } from "lucide-react";
import { useEffect, useState } from "react";

interface PulseLog {
  display_name: string;
  distance_km: number;
  category_name: string;
  run_date: string;
}

interface PulseData {
  total_verified_km: number;
  total_runners: number;
  recent_logs: PulseLog[];
}

interface VirtualCommunityPulseProps {
  slug: string;
}

export function VirtualCommunityPulse({ slug }: VirtualCommunityPulseProps) {
  const [data, setData] = useState<PulseData | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/virtual/pulse?slug=${encodeURIComponent(slug)}`, {
      cache: "no-store"
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: (PulseData & { ok?: boolean }) | null) => {
        if (!cancelled && json?.ok) {
          setData({
            total_verified_km: Number(json.total_verified_km ?? 0),
            total_runners: Number(json.total_runners ?? 0),
            recent_logs: Array.isArray(json.recent_logs) ? json.recent_logs : []
          });
        }
      })
      .catch(() => {
        // Hide gracefully on network error
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (!loaded) {
    return (
      <div
        aria-hidden="true"
        className="rounded-2xl bg-abyss/90 border border-petroleum-800 p-3.5 sm:p-4 min-h-[96px] sm:min-h-[100px]"
      />
    );
  }

  if (!data || data.recent_logs.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl bg-abyss text-white border border-petroleum-800 p-3.5 sm:p-4 space-y-2.5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-track-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Live Community Pulse
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-white tabular-nums">
          <Users className="w-3 h-3 text-track-300 shrink-0" />
          Community Total: {data.total_verified_km.toLocaleString()} km ·{" "}
          {data.total_runners} {data.total_runners === 1 ? "Runner" : "Runners"}
        </span>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto scroll-smooth pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {data.recent_logs.map((log, idx) => (
          <div
            key={`${log.display_name}-${log.run_date}-${log.distance_km}-${idx}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5 text-track-300 shrink-0" />
            <span>
              <strong className="text-white">{log.display_name}</strong> just
              logged{" "}
              <strong className="text-track-300 tabular-nums">
                +{log.distance_km} km
              </strong>{" "}
              <span className="text-slate-400">({log.category_name})</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
