"use client";

import { Camera, Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { uploadOnboardingAsset } from "@/lib/data-service";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { EventWithConfig, PhotoLink } from "@/lib/types";

function normalizeUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function PhotoLinksManager({ event }: { event: EventWithConfig }) {
  const [links, setLinks] = useState<PhotoLink[]>(event.photo_links ?? []);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const update = (idx: number, patch: Partial<PhotoLink>) =>
    setLinks((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>, idx: number) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploadingIdx(idx);
    try {
      const url = await uploadOnboardingAsset(file, "entitlements");
      update(idx, { logo_url: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setUploadingIdx(null);
    }
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (!isSupabaseConfigured()) {
        throw new Error("Saving photo links needs the live Supabase setup (not available in Demo Mode).");
      }
      const cleaned = links
        .map((l) => ({ ...l, url: normalizeUrl(l.url) }))
        .filter((l) => l.url);
      const res = await fetch("/api/organizer/photo-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id, photoLinks: cleaned })
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not save photo links.");
      setLinks(cleaned);
      setMessage("Photo links saved. They now show on your race page.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save photo links.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-track-700" />
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">Event Photos</h3>
            <p className="text-xs text-slate-500">
              Link your photographer&apos;s album or site, with an optional logo for credit. Shown on
              your race page.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setLinks((prev) => [...prev, { label: "", url: "", logo_url: "" }])}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold transition-colors duration-150"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Photo Link
        </button>
      </div>

      {links.map((item, idx) => (
        <div
          key={idx}
          className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-paper-200 bg-paper-50 p-3"
        >
          {item.logo_url ? (
            <img
              src={item.logo_url}
              alt="Photographer logo"
              className="w-12 h-12 rounded-full object-cover border border-paper-200 bg-white shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full border border-dashed border-slate-300 bg-white flex items-center justify-center text-[10px] text-slate-400 shrink-0">
              Logo
            </div>
          )}
          <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={item.label}
              onChange={(e) => update(idx, { label: e.target.value })}
              placeholder="e.g. Photos by Juan Dela Cruz"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
            <input
              type="text"
              inputMode="url"
              value={item.url}
              onChange={(e) => update(idx, { url: e.target.value })}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </div>
          <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-paper-100 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer shrink-0">
            <Upload className="w-3.5 h-3.5" />
            {uploadingIdx === idx ? "..." : "Logo"}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => uploadLogo(e, idx)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => setLinks((prev) => prev.filter((_, i) => i !== idx))}
            aria-label="Remove photo link"
            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors duration-150 shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={save}
        disabled={saving || links.length === 0}
        className="px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-900 text-white text-xs font-bold transition-colors duration-150 disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save photo links"}
      </button>
      {message && <p className="text-sm font-medium text-emerald-700">{message}</p>}
      {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
    </div>
  );
}
