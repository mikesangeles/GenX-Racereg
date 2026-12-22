"use client";

import { ChevronDown, ChevronUp, Gauge } from "lucide-react";
import { useMemo, useState } from "react";

const PRESET_DISTANCES = [
  { label: "3K", km: 3 },
  { label: "5K", km: 5 },
  { label: "10K", km: 10 },
  { label: "16K", km: 16 },
  { label: "21.1K", km: 21.0975 },
  { label: "42.2K", km: 42.195 }
];

function fmtPace(secsPerUnit: number): string {
  const m = Math.floor(secsPerUnit / 60);
  const s = Math.round(secsPerUnit % 60);
  if (s === 60) return `${m + 1}:00`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function fmtClock(totalSecs: number): string {
  const s = Math.round(totalSecs);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export function PaceCalculator() {
  const [open, setOpen] = useState(false);
  const [distanceKm, setDistanceKm] = useState(5);
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(30);
  const [seconds, setSeconds] = useState(0);

  const calc = useMemo(() => {
    const totalSecs = Math.max(0, hours * 3600 + minutes * 60 + seconds);
    const km = Math.max(0.5, distanceKm || 5);
    if (totalSecs <= 0) return null;
    const pacePerKm = totalSecs / km;
    const pacePerMi = pacePerKm * 1.60934;
    const speedKmh = km / (totalSecs / 3600);
    const splitPoints = [1, 3, 5, 10, 15, 21.0975, 30, 42.195].filter(
      (d) => d < km
    );
    const splits = splitPoints.map((d) => ({
      label: d === 21.0975 ? "21.1K" : d === 42.195 ? "42.2K" : `${d}K`,
      time: fmtClock(pacePerKm * d)
    }));
    splits.push({
      label: km === 21.0975 ? "21.1K" : km === 42.195 ? "42.2K" : `${km}K`,
      time: fmtClock(totalSecs)
    });
    return {
      paceKm: fmtPace(pacePerKm),
      paceMi: fmtPace(pacePerMi),
      speed: speedKmh.toFixed(1),
      splits
    };
  }, [distanceKm, hours, minutes, seconds]);

  return (
    <section className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-paper-50 transition-colors duration-150"
      >
        <span className="flex items-center gap-2.5">
          <Gauge className="w-5 h-5 text-track-700 shrink-0" />
          <span>
            <span className="block font-display font-bold text-base text-slate-900">
              Pace &amp; Split Calculator
            </span>
            <span className="block text-xs text-slate-500">
              Plan your target finish time &amp; min/km pace
            </span>
          </span>
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-2 border-t border-paper-200 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {PRESET_DISTANCES.map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => setDistanceKm(d.km)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors duration-150 ${
                  distanceKm === d.km
                    ? "bg-abyss text-track-300 border-abyss"
                    : "bg-paper-50 text-slate-700 border-paper-200 hover:border-slate-400"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Hours
              </label>
              <input
                type="number"
                min={0}
                max={12}
                value={hours === 0 ? "" : hours}
                placeholder="0"
                onChange={(e) => setHours(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Minutes
              </label>
              <input
                type="number"
                min={0}
                max={59}
                value={minutes === 0 ? "" : minutes}
                placeholder="0"
                onChange={(e) =>
                  setMinutes(Math.min(59, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Seconds
              </label>
              <input
                type="number"
                min={0}
                max={59}
                value={seconds === 0 ? "" : seconds}
                placeholder="0"
                onChange={(e) =>
                  setSeconds(Math.min(59, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
              />
            </div>
          </div>

          {calc && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-abyss text-white p-3 text-center">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-300">
                    Pace / km
                  </p>
                  <p className="font-mono font-extrabold text-lg text-track-300 tabular-nums">
                    {calc.paceKm}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-300">
                    Pace / mi
                  </p>
                  <p className="font-mono font-extrabold text-lg text-white tabular-nums">
                    {calc.paceMi}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-300">
                    Speed
                  </p>
                  <p className="font-mono font-extrabold text-lg text-white tabular-nums">
                    {calc.speed} km/h
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {calc.splits.map((s) => (
                  <span
                    key={s.label}
                    className="px-2.5 py-1 rounded-lg bg-paper-50 border border-paper-200 text-xs font-semibold text-slate-800 tabular-nums"
                  >
                    {s.label}: <strong className="font-mono">{s.time}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
