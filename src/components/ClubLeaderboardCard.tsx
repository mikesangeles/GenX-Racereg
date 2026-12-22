"use client";

import { Check, Copy, Users } from "lucide-react";
import { useEffect, useState } from "react";

interface ClubRow {
  name: string;
  count: number;
}

export function ClubLeaderboardCard({ eventSlug }: { eventSlug: string }) {
  const [clubs, setClubs] = useState<ClubRow[]>([]);
  const [inviteClub, setInviteClub] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/clubs?eventSlug=${encodeURIComponent(eventSlug)}`)
      .then((r) => r.json())
      .then((json: { clubs?: ClubRow[] }) => {
        if (!cancelled && Array.isArray(json.clubs)) {
          setClubs(json.clubs);
        }
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      cancelled = true;
    };
  }, [eventSlug]);

  const handleCopyInvite = async () => {
    const clean = inviteClub.trim();
    if (!clean) return;
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://reg.genxrunning.com";
    const url = `${origin}/r/${eventSlug}?club=${encodeURIComponent(clean)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <Users className="w-5 h-5 text-track-700 mt-0.5 shrink-0" />
        <div>
          <h2 className="font-display font-bold text-lg text-slate-900">
            Clubs &amp; Barkada Invite Link
          </h2>
          <p className="text-xs text-slate-500">
            Share a link that auto-fills your running club or group name for
            your friends.
          </p>
        </div>
      </div>

      {clubs.length > 0 && (
        <div className="space-y-1.5">
          {clubs.slice(0, 5).map((c, idx) => (
            <div
              key={c.name}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-paper-50 border border-paper-200 text-sm"
            >
              <span className="font-semibold text-slate-800 truncate">
                #{idx + 1} {c.name}
              </span>
              <span className="text-xs font-bold text-track-700 tabular-nums shrink-0 ml-2">
                {c.count} {c.count === 1 ? "runner" : "runners"}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={inviteClub}
          onChange={(e) => setInviteClub(e.target.value)}
          placeholder="Enter your club or barkada name..."
          className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
        />
        <button
          type="button"
          disabled={!inviteClub.trim()}
          onClick={handleCopyInvite}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-900 text-white text-xs font-bold transition-colors duration-150 disabled:opacity-50 shrink-0"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-track-300" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          {copied ? "Invite link copied!" : "Copy Invite Link"}
        </button>
      </div>
    </section>
  );
}
