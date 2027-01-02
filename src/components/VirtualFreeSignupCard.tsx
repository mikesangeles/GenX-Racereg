"use client";

import { AlertTriangle, CheckCircle2, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  formatEventDate,
  formatPhp,
  getActiveCategoryPrice
} from "@/lib/format";
import type { EventWithConfig, RacePassRecord } from "@/lib/types";
import {
  ALLOWED_VIRTUAL_APPS,
  SINGLE_CLUB_VALIDATION_MESSAGE,
  hasDisallowedMultiClubDelimiter
} from "@/lib/virtual";
import { buildDefaultWaiver } from "@/lib/waiver";
import { VirtualCommunityPulse } from "./VirtualCommunityPulse";
import { VirtualCountdownChip } from "./VirtualCountdownChip";
import { VirtualIntegrityRulesAccordion } from "./VirtualIntegrityRulesAccordion";

interface VirtualFreeSignupCardProps {
  event: EventWithConfig;
  defaultOpen?: boolean;
  hidePaidFormNote?: boolean;
  onOpenChange?: (open: boolean) => void;
  onRegistered: (pass: RacePassRecord) => void;
}

export function VirtualFreeSignupCard({
  event,
  defaultOpen = false,
  hidePaidFormNote = false,
  onOpenChange,
  onRegistered
}: VirtualFreeSignupCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [categoryId, setCategoryId] = useState("");
  const distanceGroupRef = useRef<HTMLDivElement | null>(null);
  const [shirtSizeId, setShirtSizeId] = useState(event.shirt_sizes[0]?.id ?? "");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [clubName, setClubName] = useState("");
  const [displayNickname, setDisplayNickname] = useState("");
  const [leaderboardVisibility, setLeaderboardVisibility] = useState<
    "first_last_initial" | "nickname" | "full_name" | "anonymous"
  >("first_last_initial");
  const [waitlist, setWaitlist] = useState(false);
  const [waiverOk, setWaiverOk] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState<{
    message: string;
    strongMatch: boolean;
  } | null>(null);
  const [clubSuggestions, setClubSuggestions] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/virtual/clubs?slug=${encodeURIComponent(event.slug)}`, {
      cache: "no-store"
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { ok?: boolean; clubs?: string[] } | null) => {
        if (!cancelled && json?.ok && Array.isArray(json.clubs)) {
          setClubSuggestions(json.clubs);
        }
      })
      .catch(() => {
        // Non-critical autocomplete helper
      });
    return () => {
      cancelled = true;
    };
  }, [event.slug]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const clubParam = new URLSearchParams(window.location.search).get("club");
    const trimmed = clubParam?.trim() ?? "";
    if (!trimmed) return;
    setClubName((prev) => (prev.trim() ? prev : trimmed));
  }, []);

  const hasApparel =
    event.singlet_enabled !== false || event.finisher_shirt_enabled !== false;
  const hasFreeTier =
    event.allow_free_digital_tier !== false &&
    event.categories.some(
      (c) => getActiveCategoryPrice(c, event.early_bird_until).feePhp === 0
    );
  const graceDays = event.submission_grace_days ?? 3;
  const selectedCategory = event.categories.find((c) => c.id === categoryId) ?? null;

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      onOpenChange?.(next);
      return next;
    });
  };

  const submitRegistration = async (allowPossibleDuplicate: boolean) => {
    setError("");
    if (!categoryId) {
      setError("Please choose your target distance first.");
      distanceGroupRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
      return;
    }
    if (!waiverOk) {
      setError("Please accept the event waiver and privacy notice.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Please enter a valid email address (e.g., name@gmail.com).");
      return;
    }
    if (hasDisallowedMultiClubDelimiter(clubName)) {
      setError(SINGLE_CLUB_VALIDATION_MESSAGE);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/virtual/register-free", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_id: event.id,
          category_id: categoryId,
          shirt_size_id: hasApparel && shirtSizeId ? shirtSizeId : undefined,
          full_name: fullName,
          email,
          phone,
          gender: gender || "Prefer not to say",
          birthdate,
          club_name: clubName,
          display_nickname: displayNickname.trim().slice(0, 24) || undefined,
          leaderboard_visibility: leaderboardVisibility,
          medal_interest_waitlist: waitlist,
          waiver_accepted: true,
          waiver_accepted_at: new Date().toISOString(),
          allow_possible_duplicate: allowPossibleDuplicate
        })
      });
      const json = (await res.json()) as {
        ok?: boolean;
        pass?: RacePassRecord;
        error?: string;
        possible_duplicate?: boolean;
        strong_match?: boolean;
        warning?: string;
      };
      if (res.ok && json.possible_duplicate && json.warning) {
        setDuplicateWarning({
          message: json.warning,
          strongMatch: Boolean(json.strong_match)
        });
        return;
      }
      if (!res.ok || !json.ok || !json.pass) {
        throw new Error(json.error || "Could not complete free registration.");
      }
      setDuplicateWarning(null);
      onRegistered(json.pass);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRegistration(Boolean(duplicateWarning));
  };

  return (
    <div className="space-y-3">
      {/* Virtual Run Info Banner */}
      <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4 sm:p-5 text-sm text-indigo-950 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-xs font-extrabold uppercase tracking-wide shrink-0">
              Virtual Run
            </span>
            <span className="font-bold text-indigo-950">
              {event.virtual_mode === "single"
                ? "Single-Run Mode"
                : event.virtual_mode === "both"
                  ? "Single or Cumulative Mode"
                  : "Cumulative KM Mode"}
            </span>
            <VirtualCountdownChip
              challengeStartDate={event.challenge_start_date}
              challengeEndDate={event.challenge_end_date ?? event.event_date}
              graceDays={graceDays}
            />
          </div>
          <Link
            href={`/r/${event.slug}/leaderboard`}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-100 text-xs font-bold"
          >
            <Trophy className="w-3.5 h-3.5" />
            View Leaderboard
          </Link>
        </div>

        <p className="text-xs sm:text-sm text-indigo-900">
          {event.challenge_start_date && event.challenge_end_date ? (
            <>
              Challenge Window:{" "}
              <strong>{formatEventDate(event.challenge_start_date)}</strong> to{" "}
              <strong>{formatEventDate(event.challenge_end_date)}</strong> (+
              {graceDays} grace {graceDays === 1 ? "day" : "days"} for final run
              proof uploads).
            </>
          ) : (
            <>
              Run anywhere at your own pace during the event window (+
              {graceDays} grace {graceDays === 1 ? "day" : "days"} for final run
              proof uploads).
            </>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 mr-1">
            Allowed Apps:
          </span>
          {ALLOWED_VIRTUAL_APPS.map((app) => (
            <span
              key={app}
              className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[11px] font-semibold text-indigo-900"
            >
              {app}
            </span>
          ))}
        </div>

        {event.no_completion_no_reward !== false && (
          <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
            No Completion, No Reward — physical finisher kits and digital certificates are awarded only once verified KM meets your target distance.
          </p>
        )}
      </div>

      <VirtualCommunityPulse slug={event.slug} />

      {/* Free Digital Entry (₱0) Auto-Approved Option */}
      {hasFreeTier && (
        <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Free Digital Entry · ₱0
              </p>
              <h3 className="font-display font-bold text-xl text-slate-900">
                Join Free — No GCash Needed Today
              </h3>
              <p className="text-xs text-slate-700 mt-0.5">
                Auto-approved instantly! Get your registration code, log runs in <strong>/pass</strong>, unlock your E-Certificate, and optionally upgrade to a physical Finisher Medal or Medal + Shirt Kit later.
              </p>
            </div>
            <button
              type="button"
              disabled={event.status !== "published"}
              onClick={toggleOpen}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 disabled:cursor-not-allowed text-white font-extrabold text-sm shrink-0 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {event.status !== "published"
                ? "Free Entry (Draft Preview)"
                : open
                  ? "Hide Free Form"
                  : "Register Free (₱0)"}
            </button>
          </div>

          {open && (
            <form
              onSubmit={handleSubmit}
              className="pt-3 border-t border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {error && (
                <div className="sm:col-span-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800">
                  {error}
                </div>
              )}

              <div ref={distanceGroupRef} className="sm:col-span-2">
                <p className="block text-xs font-semibold text-slate-700 mb-2">
                  Target Distance *
                  {!selectedCategory && (
                    <span className="ml-1.5 font-normal text-amber-700">
                      (required — tap one below)
                    </span>
                  )}
                </p>
                <div
                  role="radiogroup"
                  aria-label="Target Distance"
                  aria-required="true"
                  className={`grid gap-2.5 ${
                    event.categories.length >= 4
                      ? "grid-cols-2 sm:grid-cols-4"
                      : event.categories.length === 3
                        ? "grid-cols-1 sm:grid-cols-3"
                        : "grid-cols-2"
                  }`}
                >
                  {event.categories.map((c) => {
                    const selected = categoryId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setCategoryId(c.id);
                          if (error === "Please choose your target distance first.") {
                            setError("");
                          }
                        }}
                        className={`relative rounded-xl border p-3 text-left transition-all duration-150 ${
                          selected
                            ? "bg-white border-emerald-600 ring-2 ring-emerald-600/25 shadow-sm"
                            : "bg-white/80 border-emerald-200 hover:border-emerald-400 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-display font-bold text-base text-slate-900 leading-tight">
                            {c.name}
                          </span>
                          {selected && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          )}
                        </div>
                        <span className="block text-[11px] font-semibold text-slate-500 mt-0.5">
                          {c.distance_label}
                        </span>
                        <span className="inline-block mt-2 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase tracking-wide">
                          Free · ₱0
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(event.singlet_enabled !== false ||
                event.finisher_shirt_enabled !== false) &&
                event.shirt_sizes.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Preferred Shirt Size *
                    </label>
                    <select
                      required
                      value={shirtSizeId}
                      onChange={(e) => setShirtSizeId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    >
                      {event.shirt_sizes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.size_code}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (duplicateWarning) setDuplicateWarning(null);
                  }}
                  placeholder="Juan Dela Cruz"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (duplicateWarning) setDuplicateWarning(null);
                  }}
                  placeholder="juan@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (duplicateWarning) setDuplicateWarning(null);
                  }}
                  placeholder="0917 000 0000"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gender *
                </label>
                <select
                  required
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Birthdate *
                </label>
                <input
                  type="date"
                  required
                  value={birthdate}
                  onChange={(e) => {
                    setBirthdate(e.target.value);
                    if (duplicateWarning) setDuplicateWarning(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Club / Team (optional)
                </label>
                <input
                  type="text"
                  list="virtual-club-suggestions"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="Club or barkada name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
                {clubSuggestions.length > 0 && (
                  <datalist id="virtual-club-suggestions">
                    {clubSuggestions.map((club) => (
                      <option key={club} value={club} />
                    ))}
                  </datalist>
                )}
                {(() => {
                  const trimmed = clubName.trim();
                  if (/[/,;|]/.test(clubName)) {
                    return (
                      <p className="text-[11px] font-semibold text-rose-700 mt-1">
                        Please enter 1 primary club/team only (no slashes or commas).
                      </p>
                    );
                  }
                  const lower = trimmed.toLowerCase();
                  const hasExactMatch = clubSuggestions.some(
                    (c) => c.trim().toLowerCase() === lower
                  );
                  const matchedExisting = !hasExactMatch
                    ? clubSuggestions.filter((c) => {
                        const norm = c.trim().toLowerCase();
                        return norm.length >= 4 && lower.includes(norm);
                      })
                    : [];
                  const looksMultiTeam =
                    trimmed.length > 0 &&
                    !hasExactMatch &&
                    (/\band\b/i.test(trimmed) ||
                      /\bteam\b.+\bteam\b/i.test(trimmed) ||
                      /\bclub\b.+\bclub\b/i.test(trimmed) ||
                      matchedExisting.length >= 2);
                  if (looksMultiTeam) {
                    return (
                      <p className="text-[11px] font-semibold text-amber-700 mt-1">
                        Looks like you may have listed 2 teams. Please enter 1 primary club only so your KM counts accurately on the team leaderboard.
                      </p>
                    );
                  }
                  return (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Enter 1 primary club or team (counts toward the team leaderboard).
                    </p>
                  );
                })()}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nickname / Display Name (optional)
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={displayNickname}
                  onChange={(e) => setDisplayNickname(e.target.value.slice(0, 24))}
                  placeholder="e.g. Tito Mike, Jay, or leave blank"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Used on your E-Bib &amp; E-Certificate if filled. Your real name stays private with the organizer for records &amp; shipping.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Leaderboard Name Preference
                </label>
                <select
                  value={leaderboardVisibility}
                  onChange={(e) =>
                    setLeaderboardVisibility(
                      e.target.value as
                        | "first_last_initial"
                        | "nickname"
                        | "full_name"
                        | "anonymous"
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="first_last_initial">
                    First Name + Last Initial (e.g., Juan D.)
                  </option>
                  <option value="nickname">
                    My Nickname / Alias
                  </option>
                  <option value="full_name">
                    Full Name (e.g., Juan Dela Cruz)
                  </option>
                  <option value="anonymous">
                    Anonymous (e.g., J***)
                  </option>
                </select>
              </div>

              <label className="sm:col-span-2 flex items-start gap-2.5 rounded-xl bg-white border border-emerald-200 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={waitlist}
                  onChange={(e) => setWaitlist(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600"
                />
                <span className="text-xs text-slate-800">
                  <strong>Notify me when the Finisher Kit pre-order opens</strong>{" "}
                  (Interested in the physical Metal Medal / Finisher Shirt — no commitment today).
                </span>
              </label>

              <VirtualIntegrityRulesAccordion className="sm:col-span-2" />

              <label className="sm:col-span-2 flex items-start gap-2.5 cursor-pointer text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={waiverOk}
                  onChange={(e) => setWaiverOk(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600"
                />
                <span>
                  I accept the{" "}
                  <strong>{event.title}</strong> waiver &amp; RA 10173 Data
                  Privacy notice. I agree that my chosen display name and verified KM may appear on the public leaderboard (editable anytime in <strong>/pass</strong>).{" "}
                  <span className="text-slate-500">
                    ({(event.waiver_text || buildDefaultWaiver(event.title, "virtual")).slice(0, 90)}...)
                  </span>
                </span>
              </label>

              <div className="sm:col-span-2 space-y-2">
                {selectedCategory ? (
                  <p className="rounded-xl bg-white border border-emerald-200 px-3 py-2 text-xs text-slate-800">
                    Selected distance:{" "}
                    <strong className="text-emerald-800">
                      {selectedCategory.name}
                    </strong>{" "}
                    <span className="text-slate-500">
                      ({selectedCategory.distance_label})
                    </span>
                  </p>
                ) : (
                  <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800">
                    No distance selected yet — please choose your target distance above.
                  </p>
                )}
                {duplicateWarning && (
                  <div
                    role="status"
                    className="rounded-xl bg-amber-50 border-2 border-amber-300 p-3.5 text-xs text-amber-950 space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold text-amber-900">
                          {duplicateWarning.strongMatch
                            ? "Possible Duplicate Registration"
                            : "Shared Email or Mobile Number"}
                        </p>
                        <p className="leading-relaxed">
                          {duplicateWarning.message}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-6">
                      <a
                        href="https://www.facebook.com/GenXRunning"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-bold"
                      >
                        Message GEN-X RUNNING on Facebook
                      </a>
                      <button
                        type="button"
                        onClick={() => setDuplicateWarning(null)}
                        className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold"
                      >
                        Go Back &amp; Edit
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => submitRegistration(true)}
                        className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                      >
                        {submitting
                          ? "Continuing..."
                          : "Continue Registering Anyway"}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? "Completing Free Registration..."
                    : duplicateWarning
                      ? "Confirm & Complete Free Registration (₱0)"
                      : "Complete Free Digital Registration (₱0)"}
                </button>
              </div>
            </form>
          )}

          {/* Dynamic Optional Paid Upgrade & 5-Region Shipping Preview */}
          <div className="rounded-xl bg-white/90 border border-indigo-200 px-3.5 py-2.5 text-[11px] text-slate-700 space-y-1 tabular-nums">
            <p className="font-semibold text-indigo-950">
              Optional Physical Kit Upgrades (after signup, via /pass):{" "}
              <span className="font-bold">
                Medal Only {formatPhp(Math.max(0, Number(event.medal_only_price_php ?? 595)))}
              </span>{" "}
              ·{" "}
              <span className="font-bold">
                Medal + Finisher Shirt{" "}
                {formatPhp(Math.max(0, Number(event.medal_shirt_price_php ?? 1095)))}
              </span>
            </p>
            <p className="text-slate-600">
              <strong className="text-slate-800">Regional Shipping:</strong>{" "}
              {(["NCR", "Luzon", "Visayas", "Mindanao", "Island"] as const)
                .map((region) => {
                  const rates = event.shipping_rates_json ?? {
                    NCR: 100,
                    Luzon: 100,
                    Visayas: 120,
                    Mindanao: 130,
                    Island: 150
                  };
                  const rate = Number(rates[region] ?? 100);
                  return `${region} ${formatPhp(rate)}`;
                })
                .join(" · ")}
            </p>
          </div>

          {!hidePaidFormNote && (
            <p className="text-[11px] text-emerald-900">
              Register below for free (₱0) to lock in your Digital E-Bib and track your challenge KM progress.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
