"use client";

import {
  CheckCircle2,
  Circle,
  Gift,
  Plus,
  Trash2
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured
} from "@/lib/supabase/client";
import { formatPhp } from "@/lib/format";
import type { ComplimentaryKitRecord, EventWithConfig } from "@/lib/types";

const DEMO_PREFIX = "genx-racereg-comp-kits-";
const REASONS = [
  "Sponsor / VIP",
  "Media / Photographer",
  "Volunteer / Crew",
  "Raffle / Giveaway",
  "LGU / Partner"
];

export function ComplimentaryKitsCard({ event }: { event: EventWithConfig }) {
  const [kits, setKits] = useState<ComplimentaryKitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [recipientName, setRecipientName] = useState("");
  const [categoryName, setCategoryName] = useState(
    event.categories[0]?.name ?? ""
  );
  const [singletSize, setSingletSize] = useState(
    event.shirt_sizes[0]?.size_code ?? ""
  );
  const [finisherShirtSize, setFinisherShirtSize] = useState(
    event.shirt_sizes[0]?.size_code ?? ""
  );
  const [extraItems, setExtraItems] = useState("");
  const [bibNumber, setBibNumber] = useState("");
  const [reason, setReason] = useState(REASONS[0]);
  const [notes, setNotes] = useState("");

  const loadKits = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const client = isSupabaseConfigured()
        ? createBrowserSupabaseClient()
        : null;
      if (!client) {
        const raw =
          typeof window !== "undefined"
            ? window.localStorage.getItem(DEMO_PREFIX + event.id)
            : null;
        setKits(raw ? (JSON.parse(raw) as ComplimentaryKitRecord[]) : []);
        return;
      }
      const { data, error: qErr } = await client
        .from("complimentary_kits")
        .select("*")
        .eq("event_id", event.id)
        .order("created_at", { ascending: false });
      if (qErr) throw new Error(qErr.message);
      setKits((data ?? []) as ComplimentaryKitRecord[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load complimentary kits."
      );
    } finally {
      setLoading(false);
    }
  }, [event.id]);

  useEffect(() => {
    loadKits();
  }, [loadKits]);

  const persistDemo = (rows: ComplimentaryKitRecord[]) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_PREFIX + event.id, JSON.stringify(rows));
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = recipientName.trim();
    if (!cleanName) {
      setError("Recipient name is required.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const payload = {
        event_id: event.id,
        recipient_name: cleanName,
        category_name: categoryName.trim(),
        singlet_size: singletSize.trim(),
        finisher_shirt_size:
          event.finisher_shirt_enabled !== false
            ? finisherShirtSize.trim()
            : "",
        extra_items: extraItems.trim(),
        bib_number: bibNumber.trim(),
        reason,
        notes: notes.trim(),
        claimed: false,
        claimed_at: null
      };

      const client = isSupabaseConfigured()
        ? createBrowserSupabaseClient()
        : null;
      if (!client) {
        const next: ComplimentaryKitRecord = {
          ...payload,
          id: `comp-${Date.now()}`,
          created_at: new Date().toISOString()
        };
        const updated = [next, ...kits];
        setKits(updated);
        persistDemo(updated);
      } else {
        const { data, error: iErr } = await client
          .from("complimentary_kits")
          .insert(payload)
          .select("*")
          .single();
        if (iErr) throw new Error(iErr.message);
        setKits((prev) => [data as ComplimentaryKitRecord, ...prev]);
      }

      setRecipientName("");
      setExtraItems("");
      setBibNumber("");
      setNotes("");
      setShowForm(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not add complimentary kit."
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleClaimed = async (kit: ComplimentaryKitRecord) => {
    const nextClaimed = !kit.claimed;
    const claimedAt = nextClaimed ? new Date().toISOString() : null;
    try {
      const client = isSupabaseConfigured()
        ? createBrowserSupabaseClient()
        : null;
      if (!client) {
        const updated = kits.map((k) =>
          k.id === kit.id
            ? { ...k, claimed: nextClaimed, claimed_at: claimedAt }
            : k
        );
        setKits(updated);
        persistDemo(updated);
      } else {
        const { error: uErr } = await client
          .from("complimentary_kits")
          .update({ claimed: nextClaimed, claimed_at: claimedAt })
          .eq("id", kit.id);
        if (uErr) throw new Error(uErr.message);
        setKits((prev) =>
          prev.map((k) =>
            k.id === kit.id
              ? { ...k, claimed: nextClaimed, claimed_at: claimedAt }
              : k
          )
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Remove this complimentary kit entry?")) return;
    try {
      const client = isSupabaseConfigured()
        ? createBrowserSupabaseClient()
        : null;
      if (!client) {
        const updated = kits.filter((k) => k.id !== id);
        setKits(updated);
        persistDemo(updated);
      } else {
        const { error: dErr } = await client
          .from("complimentary_kits")
          .delete()
          .eq("id", id);
        if (dErr) throw new Error(dErr.message);
        setKits((prev) => prev.filter((k) => k.id !== id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete entry.");
    }
  };

  const claimedCount = kits.filter((k) => k.claimed).length;

  return (
    <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Gift className="w-5 h-5 text-track-700 mt-0.5 shrink-0" />
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Complimentary Race Kits (₱0 · Non-Billed)
            </h3>
            <p className="text-xs text-slate-500">
              Track VIP, sponsor, media, crew, and giveaway kits separately from
              paid registrations and{" "}
              {event.admin_fee_php > 0
                ? `${formatPhp(event.admin_fee_php)} web fee billing`
                : "billing"}
              .
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-700 tabular-nums">
            {claimedCount} / {kits.length} released
          </span>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-abyss hover:bg-petroleum-900 text-white text-xs font-bold transition-colors duration-150"
          >
            <Plus className="w-3.5 h-3.5" />
            {showForm ? "Cancel" : "Add Comp Kit"}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Recipient Name *"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={bibNumber}
              onChange={(e) => setBibNumber(e.target.value)}
              placeholder="Bib # (optional)"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
            <select
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="">Any / No Category</option>
              {event.categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={singletSize}
              onChange={(e) => setSingletSize(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="">No Singlet</option>
              {event.shirt_sizes.map((s) => (
                <option key={s.id} value={s.size_code}>
                  Singlet: {s.size_code}
                </option>
              ))}
            </select>
            {event.finisher_shirt_enabled !== false && (
              <select
                value={finisherShirtSize}
                onChange={(e) => setFinisherShirtSize(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">No Finisher Shirt</option>
                {event.shirt_sizes.map((s) => (
                  <option key={s.id} value={s.size_code}>
                    Finisher Shirt: {s.size_code}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={extraItems}
              onChange={(e) => setExtraItems(e.target.value)}
              placeholder="Extra items (e.g. Trucker Cap, Jacket L)"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold transition-colors duration-150 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Complimentary Kit"}
            </button>
          </div>
        </form>
      )}

      {error && <p className="text-xs font-medium text-rose-700">{error}</p>}

      {loading ? (
        <p className="text-xs text-slate-500">Loading complimentary kits...</p>
      ) : kits.length === 0 ? (
        <p className="text-xs text-slate-500">
          No complimentary kits logged yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-paper-200">
                <th className="py-2 pr-2">Status</th>
                <th className="py-2 pr-2">Recipient</th>
                <th className="py-2 pr-2">Reason</th>
                <th className="py-2 pr-2">Kit / Sizes</th>
                <th className="py-2 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-100">
              {kits.map((k) => (
                <tr key={k.id}>
                  <td className="py-2.5 pr-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleClaimed(k)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors duration-150 ${
                        k.claimed
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {k.claimed ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Circle className="w-3.5 h-3.5" />
                      )}
                      {k.claimed ? "Released" : "Pending"}
                    </button>
                  </td>
                  <td className="py-2.5 pr-2">
                    <span className="font-semibold text-slate-900">
                      {k.recipient_name}
                    </span>
                    {k.bib_number && (
                      <span className="text-[11px] text-slate-500 ml-1.5">
                        #{k.bib_number}
                      </span>
                    )}
                    {k.notes && (
                      <span className="block text-[11px] text-slate-500">
                        {k.notes}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-2 text-slate-700 whitespace-nowrap">
                    {k.reason}
                  </td>
                  <td className="py-2.5 pr-2 text-slate-700">
                    {[
                      k.category_name,
                      k.singlet_size ? `Singlet: ${k.singlet_size}` : "",
                      k.finisher_shirt_size
                        ? `Finisher: ${k.finisher_shirt_size}`
                        : "",
                      k.extra_items
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(k.id)}
                      aria-label="Delete complimentary kit"
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
