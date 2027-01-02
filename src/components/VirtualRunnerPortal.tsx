"use client";

import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  Package,
  ShoppingBag,
  Sparkles,
  Trophy,
  Upload,
  XCircle
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getEventBySlug } from "@/lib/data-service";
import { formatPhp, formatTimestamp } from "@/lib/format";
import {
  RECEIPT_PROOF_PRESET,
  RUN_PROOF_PRESET,
  compressImage
} from "@/lib/image-compress";
import type {
  EntitlementImage,
  RacePassRecord,
  VirtualRunLogRecord
} from "@/lib/types";
import {
  ALLOWED_VIRTUAL_APPS,
  FULFILLMENT_STATUS_LABELS,
  SHIPPING_REGIONS,
  computeAidStationMilestones,
  computeEffortBadges,
  computeGraceDeadlineIso,
  computeOverachieverBadge,
  computeTrophyBadges,
  formatPace,
  formatSecondsToHms,
  getShippingRateForRegion,
  isPastGraceWindow,
  parseTargetKm
} from "@/lib/virtual";
import { VirtualCheckInCardModal } from "./VirtualCheckInCardModal";
import { VirtualFinisherCard } from "./VirtualFinisherCard";
import { VirtualIntegrityRulesAccordion } from "./VirtualIntegrityRulesAccordion";

interface VirtualRunnerPortalProps {
  pass: RacePassRecord;
}

export function VirtualRunnerPortal({ pass }: VirtualRunnerPortalProps) {
  const targetKm = parseTargetKm(pass.distance_label, pass.category_name);
  const [logs, setLogs] = useState<VirtualRunLogRecord[]>([]);
  const [verifiedKm, setVerifiedKm] = useState(Number(pass.verified_km ?? 0));
  const [finisherVerified, setFinisherVerified] = useState(
    Boolean(pass.virtual_finisher_verified)
  );
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cardModal, setCardModal] = useState<{
    mode: "checkin" | "finisher";
    runLog?: VirtualRunLogRecord | null;
  } | null>(null);
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);

  // Run log submission form
  const [runDate, setRunDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [distanceKm, setDistanceKm] = useState("");
  const [elapsedHrs, setElapsedHrs] = useState("");
  const [elapsedMin, setElapsedMin] = useState("");
  const [elapsedSec, setElapsedSec] = useState("");
  const minInputRef = useRef<HTMLInputElement | null>(null);
  const secInputRef = useRef<HTMLInputElement | null>(null);
  const [sourceApp, setSourceApp] = useState<string>("Strava");
  const [activityUrl, setActivityUrl] = useState("");
  const [isTreadmill, setIsTreadmill] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [integrityAccepted, setIntegrityAccepted] = useState(false);
  const [showIntegrityRules, setShowIntegrityRules] = useState(false);
  const [submittingLog, setSubmittingLog] = useState(false);

  // Self-serve upgrade form
  const [upgradeTier, setUpgradeTier] = useState<"medal_only" | "medal_shirt">(
    "medal_only"
  );
  const [upgradeRegion, setUpgradeRegion] = useState<string>(
    pass.shipping_region || "NCR"
  );
  const [upgradeAddress, setUpgradeAddress] = useState(
    pass.shipping_address || ""
  );
  const [engravingName, setEngravingName] = useState(pass.engraving_name || "");
  const [shirtSize, setShirtSize] = useState(
    pass.finisher_shirt_size || pass.shirt_size_code || "M"
  );
  const [upgradeGcashRef, setUpgradeGcashRef] = useState("");
  const [upgradeReceipt, setUpgradeReceipt] = useState<File | null>(null);
  const [submittingUpgrade, setSubmittingUpgrade] = useState(false);
  const [localFulfillment, setLocalFulfillment] = useState(
    pass.fulfillment_status || "none"
  );
  const [localRewardTier, setLocalRewardTier] = useState(
    pass.reward_tier || "standard"
  );
  const [entitlementImages, setEntitlementImages] = useState<EntitlementImage[]>(
    []
  );

  // Display name / leaderboard visibility preferences
  const [displayNickname, setDisplayNickname] = useState(
    pass.display_nickname || ""
  );
  const [leaderboardVisibility, setLeaderboardVisibility] = useState<
    "first_last_initial" | "nickname" | "full_name" | "anonymous"
  >(pass.leaderboard_visibility || "first_last_initial");
  const [savingPrefs, setSavingPrefs] = useState(false);

  const handleSaveDisplayPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/virtual/display-prefs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_code: pass.registration_code,
          display_nickname: displayNickname.trim().slice(0, 24) || null,
          leaderboard_visibility: leaderboardVisibility
        })
      });
      const json = (await res.json()) as {
        ok?: boolean;
        display_nickname?: string | null;
        leaderboard_visibility?: "first_last_initial" | "nickname" | "full_name" | "anonymous";
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not save display preferences.");
      }
      setDisplayNickname(json.display_nickname ?? "");
      if (json.leaderboard_visibility) {
        setLeaderboardVisibility(json.leaderboard_visibility);
      }
      setSuccess(
        "Display name & leaderboard preference saved! Refresh your E-Bib download to see any new nickname."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save preferences."
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getEventBySlug(pass.event_slug)
      .then((ev) => {
        if (!cancelled && Array.isArray(ev?.entitlement_images)) {
          setEntitlementImages(
            ev.entitlement_images.filter((img) => Boolean(img?.image_url))
          );
        }
      })
      .catch(() => {
        // Non-critical concept previews
      });
    return () => {
      cancelled = true;
    };
  }, [pass.event_slug]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch(
        `/api/virtual/logs?code=${encodeURIComponent(pass.registration_code)}`,
        { cache: "no-store" }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        verified_km?: number;
        virtual_finisher_verified?: boolean;
        logs?: VirtualRunLogRecord[];
      };
      if (res.ok && json.ok) {
        setLogs(json.logs ?? []);
        if (typeof json.verified_km === "number") {
          setVerifiedKm(json.verified_km);
        }
        if (typeof json.virtual_finisher_verified === "boolean") {
          setFinisherVerified(json.virtual_finisher_verified);
        }
      }
    } catch {
      // Keep UI usable
    } finally {
      setLoadingLogs(false);
    }
  }, [pass.registration_code]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const progressPct = Math.min(100, Math.round((verifiedKm / targetKm) * 100));
  const remainingKm = Math.max(0, targetKm - verifiedKm);
  const pastGrace = isPastGraceWindow(
    pass.challenge_end_date,
    pass.submission_grace_days
  );
  const graceDeadline = computeGraceDeadlineIso(
    pass.challenge_end_date,
    pass.submission_grace_days
  );
  const toPhDateInput = (iso?: string | null): string | undefined => {
    if (!iso) return undefined;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return undefined;
    return new Date(ms).toLocaleDateString("en-CA", {
      timeZone: "Asia/Manila"
    });
  };
  const toPhShortDate = (iso?: string | null): string => {
    if (!iso) return "";
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return "";
    return new Date(ms).toLocaleDateString("en-PH", {
      timeZone: "Asia/Manila",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  };
  const minRunDate = toPhDateInput(pass.challenge_start_date);
  const maxRunDate = toPhDateInput(pass.challenge_end_date);
  const challengeStartLabel = toPhShortDate(pass.challenge_start_date);
  const challengeEndLabel = toPhShortDate(pass.challenge_end_date);
  const graceDateLabel = toPhShortDate(graceDeadline || pass.challenge_end_date);
  const [copiedGcash, setCopiedGcash] = useState(false);

  const preorderOpenMs = pass.upgrade_preorder_open_at
    ? Date.parse(pass.upgrade_preorder_open_at)
    : Number.NaN;
  const preorderNotOpenYet =
    !Number.isNaN(preorderOpenMs) && Date.now() < preorderOpenMs;
  const preorderOpenLabel = !Number.isNaN(preorderOpenMs)
    ? new Date(preorderOpenMs).toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric"
      })
    : "";
  const canUpgrade =
    localRewardTier === "digital_free" &&
    (!pass.upgrade_preorder_close_at ||
      Date.now() <= Date.parse(pass.upgrade_preorder_close_at));
  const canEngrave = Boolean(
    pass.engraving_cutoff_at &&
      Date.now() <= Date.parse(pass.engraving_cutoff_at)
  );
  const hasOrganizerGcash = Boolean(
    pass.gcash_account_name?.trim() && pass.gcash_number?.trim()
  );

  const medalPrice = Math.max(0, Number(pass.medal_only_price_php ?? 595));
  const medalShirtPrice = Math.max(0, Number(pass.medal_shirt_price_php ?? 1095));
  const upgradeItemFee =
    upgradeTier === "medal_shirt" ? medalShirtPrice : medalPrice;
  const upgradeShippingFee = getShippingRateForRegion(
    pass.shipping_rates_json,
    upgradeRegion
  );
  const upgradeTotalFee = upgradeItemFee + upgradeShippingFee;

  const hasPendingLog = logs.some((l) => l.status === "pending");
  const statusBadgeLabel = finisherVerified
    ? "Finisher Verified"
    : hasPendingLog
      ? "Pending Review"
      : "In Progress";

  const handleSubmitRunLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (
      (minRunDate && runDate < minRunDate) ||
      (maxRunDate && runDate > maxRunDate)
    ) {
      const rangeText =
        challengeStartLabel && challengeEndLabel
          ? `${challengeStartLabel} – ${challengeEndLabel}`
          : challengeStartLabel
            ? `on or after ${challengeStartLabel}`
            : `on or before ${challengeEndLabel}`;
      setError(
        `Run date must be within the challenge window (${rangeText}). Grace days are only for uploading proof of runs completed during the challenge.`
      );
      return;
    }
    if (!proofFile) {
      setError("Please attach a proof screenshot.");
      return;
    }

    const hrs = Math.max(0, Math.min(99, Number.parseInt(elapsedHrs || "0", 10) || 0));
    const mins = Number.parseInt(elapsedMin || "0", 10) || 0;
    const secs = Number.parseInt(elapsedSec || "0", 10) || 0;
    if (mins < 0 || mins > 59) {
      setError("Minutes must be between 0 and 59.");
      return;
    }
    if (secs < 0 || secs > 59) {
      setError("Seconds must be between 0 and 59.");
      return;
    }
    const totalSeconds = hrs * 3600 + mins * 60 + secs;
    if (totalSeconds <= 0) {
      setError("Please enter your elapsed run time (greater than 00:00:00).");
      return;
    }
    const formattedElapsedHms = `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

    setSubmittingLog(true);
    try {
      const optimizedProof = await compressImage(proofFile, RUN_PROOF_PRESET);
      const fd = new FormData();
      fd.set("registration_code", pass.registration_code);
      fd.set("run_date", runDate);
      fd.set("distance_km", distanceKm);
      fd.set("elapsed_hms", formattedElapsedHms);
      fd.set("source_app", sourceApp);
      fd.set("activity_image_url", activityUrl);
      fd.set("is_treadmill", String(isTreadmill));
      fd.set("proof", optimizedProof.file);

      const res = await fetch("/api/virtual/logs", {
        method: "POST",
        body: fd
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not submit run log.");
      }

      setDistanceKm("");
      setElapsedHrs("");
      setElapsedMin("");
      setElapsedSec("");
      setActivityUrl("");
      setProofFile(null);
      setIsTreadmill(false);
      setSuccess(
        "Submitted! Status stays Pending until verified during our daily review window (on or before 11:00 PM PHT)."
      );
      await loadLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleSubmitUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!upgradeReceipt) {
      setError("Please upload your GCash payment receipt screenshot.");
      return;
    }

    setSubmittingUpgrade(true);
    try {
      const optimizedReceipt = await compressImage(
        upgradeReceipt,
        RECEIPT_PROOF_PRESET
      );
      const fd = new FormData();
      fd.set("registration_code", pass.registration_code);
      fd.set("reward_tier", upgradeTier);
      fd.set("shipping_region", upgradeRegion);
      fd.set("shipping_address", upgradeAddress);
      fd.set("engraving_name", canEngrave ? engravingName : "");
      fd.set("finisher_shirt_size", shirtSize);
      fd.set("gcash_ref_no", upgradeGcashRef);
      fd.set("receipt", optimizedReceipt.file);

      const res = await fetch("/api/virtual/upgrade", {
        method: "POST",
        body: fd
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not submit upgrade.");
      }

      setLocalRewardTier(upgradeTier);
      setLocalFulfillment("awaiting_upgrade_payment");
      setSuccess(
        "Upgrade request submitted! Organizer will verify your GCash payment shortly."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upgrade failed.");
    } finally {
      setSubmittingUpgrade(false);
    }
  };

  return (
    <section className="px-5 pb-6 sm:px-7 sm:pb-7 space-y-5 border-t border-paper-200 pt-5">
      {/* Progress Tracker */}
      <div className="rounded-2xl bg-paper-50 border border-paper-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
              Virtual Challenge Progress
            </p>
            <h3 className="font-display font-bold text-2xl text-slate-900 tabular-nums">
              {verifiedKm.toFixed(2)} / {targetKm} km{" "}
              <span className="text-sm font-semibold text-slate-500">
                ({progressPct}%)
              </span>
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                finisherVerified
                  ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
                  : hasPendingLog
                    ? "bg-amber-100 text-amber-900 border border-amber-200"
                    : "bg-indigo-100 text-indigo-900 border border-indigo-200"
              }`}
            >
              {finisherVerified ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              {statusBadgeLabel}
            </span>
            <Link
              href={`/r/${pass.event_slug}/leaderboard`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-white border border-paper-200 text-slate-800 hover:bg-paper-100"
            >
              <Trophy className="w-3.5 h-3.5 text-track-700" />
              Leaderboard
            </Link>
          </div>
        </div>

        <div className="h-3 rounded-full bg-paper-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              finisherVerified ? "bg-emerald-600" : "bg-track-600"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <p className="text-xs text-slate-600 tabular-nums">
          {finisherVerified
            ? "Target reached and verified! Your digital finisher rewards are unlocked below."
            : `${remainingKm.toFixed(2)} km remaining to complete your ${pass.category_name} challenge`}
          {graceDeadline && (
            <>
              {" "}
              · Proof upload deadline: {formatTimestamp(graceDeadline)}
            </>
          )}
        </p>

        {(() => {
          const bonus = computeOverachieverBadge(
            verifiedKm,
            targetKm,
            finisherVerified
          );
          if (!bonus) return null;
          const isGold = bonus.tone === "gold";
          return (
            <div className="pt-0.5">
              <span
                title={
                  bonus.tier
                    ? `${bonus.tier} — +${bonus.bonusKm.toFixed(2)} km beyond your ${targetKm} km target`
                    : `+${bonus.bonusKm.toFixed(2)} km beyond your ${targetKm} km target`
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold tabular-nums ${
                  isGold
                    ? "bg-amber-50 border-amber-300 text-amber-900"
                    : "bg-track-50 border-track-300 text-track-900"
                }`}
              >
                {bonus.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={bonus.image}
                    alt={bonus.shortLabel ?? "Bonus KM badge"}
                    className="w-5 h-5 object-contain shrink-0"
                  />
                ) : (
                  <Sparkles
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isGold ? "text-amber-500" : "text-track-700"
                    }`}
                  />
                )}
                {bonus.shortLabel
                  ? `${bonus.shortLabel} · +${bonus.bonusKm.toFixed(2)} km bonus`
                  : `+${bonus.bonusKm.toFixed(2)} km bonus`}
              </span>
            </div>
          );
        })()}

        {/* Aid-Station Milestones (25% · 50% · 75% · 100%) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {computeAidStationMilestones(verifiedKm, targetKm).map((ms) => (
            <div
              key={ms.pct}
              className={`rounded-xl border px-3 py-2 text-center transition-colors ${
                ms.unlocked
                  ? "bg-track-50 border-track-400 shadow-sm ring-1 ring-track-300/60"
                  : "bg-paper-50 border-paper-200 opacity-75"
              }`}
            >
              <p
                className={`text-[10px] font-extrabold uppercase tracking-wider tabular-nums ${
                  ms.unlocked ? "text-track-700" : "text-slate-400"
                }`}
              >
                {ms.pct}%
              </p>
              <p
                className={`text-xs font-bold leading-tight mt-0.5 ${
                  ms.unlocked ? "text-abyss" : "text-slate-500"
                }`}
              >
                {ms.label}
              </p>
              <p className="text-[10px] text-slate-500 tabular-nums mt-0.5">
                {ms.unlocked
                  ? "Unlocked!"
                  : `${ms.remainingKm.toFixed(1)} km left`}
              </p>
            </div>
          ))}
        </div>

        {/* Collectible Badge Trophy Case */}
        {(() => {
          const trophyBadges = computeTrophyBadges({
            logs,
            verifiedKm,
            targetKm,
            finisherVerified
          });
          const earnedCount = trophyBadges.filter((b) => b.earned).length;
          const activeBadge =
            trophyBadges.find((b) => b.id === selectedBadgeId) ?? null;

          return (
            <div className="rounded-xl bg-paper-50 border border-paper-200 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Badges / Trophy Case
                </p>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-paper-200 text-[11px] font-bold text-track-700 tabular-nums">
                  {earnedCount} / {trophyBadges.length} unlocked
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2">
                {trophyBadges.map((b) => {
                  const isSelected = b.id === selectedBadgeId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      title={`${b.title} — ${b.rule}`}
                      aria-pressed={isSelected}
                      onClick={() =>
                        setSelectedBadgeId((cur) => (cur === b.id ? null : b.id))
                      }
                      className={`group flex flex-col items-center gap-1 rounded-xl p-1.5 border transition-all text-center ${
                        b.earned
                          ? b.tone === "gold"
                            ? "bg-amber-50/70 border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.28)]"
                            : "bg-track-50/80 border-track-400 shadow-[0_0_12px_rgba(74,227,232,0.32)]"
                          : "bg-white/70 border-paper-200 hover:border-slate-300"
                      } ${isSelected ? "ring-2 ring-abyss" : ""}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={b.image}
                        alt={b.title}
                        className={`w-12 h-12 sm:w-11 sm:h-11 object-contain transition-transform group-hover:scale-105 ${
                          b.earned ? "" : "opacity-35 grayscale"
                        }`}
                      />
                      <span
                        className={`text-[10px] font-bold leading-tight line-clamp-2 ${
                          b.earned ? "text-slate-900" : "text-slate-400"
                        }`}
                      >
                        {b.title.replace(/\s*\([^)]*\)/, "")}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeBadge && (
                <div
                  className={`rounded-xl border px-3 py-2.5 flex items-start gap-2.5 text-xs ${
                    activeBadge.earned
                      ? activeBadge.tone === "gold"
                        ? "bg-amber-50 border-amber-300 text-amber-950"
                        : "bg-track-50 border-track-300 text-abyss"
                      : "bg-white border-paper-200 text-slate-700"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeBadge.image}
                    alt={activeBadge.title}
                    className={`w-10 h-10 object-contain shrink-0 ${
                      activeBadge.earned ? "" : "opacity-40 grayscale"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-extrabold text-sm leading-tight">
                        {activeBadge.title}
                      </p>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                          activeBadge.earned
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-paper-100 text-slate-500"
                        }`}
                      >
                        {activeBadge.earned ? "Earned" : "Locked"}
                      </span>
                    </div>
                    <p className="mt-0.5 opacity-90">{activeBadge.rule}</p>
                    <p className="mt-0.5 font-semibold text-track-800 tabular-nums">
                      {activeBadge.hint}
                    </p>
                  </div>
                </div>
              )}

              <p className="text-[10px] text-slate-400">
                Tap any emblem to see unlock rules &amp; progress.
              </p>
            </div>
          );
        })()}

        {/* Dynamic Effort Badges */}
        {(() => {
          const badges = computeEffortBadges(logs, pass.challenge_start_date);
          if (badges.length === 0) return null;
          return (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
                Effort Badges:
              </span>
              {badges.map((b) => (
                <span
                  key={b.id}
                  title={b.description}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-900 text-[11px] font-bold"
                >
                  <Sparkles className="w-3 h-3 text-indigo-600" />
                  {b.label}
                </span>
              ))}
            </div>
          );
        })()}

        {(finisherVerified || verifiedKm >= targetKm) && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setCardModal({ mode: "finisher" })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors"
            >
              <Camera className="w-4 h-4" />
              Create Finisher Card
            </button>
          </div>
        )}

        {!finisherVerified && (
          <div className="rounded-xl bg-paper-50 border border-dashed border-paper-300 px-3.5 py-3 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-slate-800">
                E-Certificate Locked — Unlocks automatically once you reach{" "}
                {targetKm} km verified.
              </p>
              <p className="text-slate-500 tabular-nums mt-0.5">
                Current progress: {verifiedKm.toFixed(2)} / {targetKm} km verified
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Nickname & Leaderboard Privacy Preference */}
      {!pass.is_masked && (
        <form
          onSubmit={handleSaveDisplayPrefs}
          className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5 space-y-3"
        >
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Display Name &amp; Privacy
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Customize what appears on your E-Bib, E-Certificate &amp; public Leaderboard. Your legal Full Name stays private with the organizer.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <option value="nickname">My Nickname / Alias</option>
                <option value="full_name">Full Name (e.g., Juan Dela Cruz)</option>
                <option value="anonymous">Anonymous (e.g., J***)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPrefs}
              className="px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold disabled:opacity-50 transition-colors"
            >
              {savingPrefs ? "Saving..." : "Save Display Preference"}
            </button>
          </div>
        </form>
      )}

      {/* Fulfillment / Tracking Banner */}
      {(localFulfillment !== "none" || pass.tracking_number) && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 p-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Package className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-sky-800">
                Finisher Kit Fulfillment
              </p>
              <p className="text-sm font-bold text-slate-900">
                {FULFILLMENT_STATUS_LABELS[localFulfillment] ?? localFulfillment}
              </p>
              {pass.tracking_number && (
                <p className="text-xs text-slate-700 mt-0.5 tabular-nums">
                  {pass.courier ? `${pass.courier} · ` : ""}Tracking #:{" "}
                  <strong>{pass.tracking_number}</strong>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Digital Finisher Rewards */}
      {finisherVerified && (() => {
        const approvedLogs = logs.filter((l) => l.status === "approved");
        const totalSeconds = approvedLogs.reduce(
          (sum, l) => sum + Number(l.elapsed_seconds ?? 0),
          0
        );
        const totalKmLogs = approvedLogs.reduce(
          (sum, l) => sum + Number(l.distance_km ?? 0),
          0
        );
        const effectiveKm = totalKmLogs > 0 ? totalKmLogs : verifiedKm;
        const avgPaceSecs =
          effectiveKm > 0 && totalSeconds > 0
            ? totalSeconds / effectiveKm
            : 0;
        const compIso =
          pass.virtual_finisher_verified_at ||
          approvedLogs[0]?.run_date ||
          new Date().toISOString();
        const compDate = new Intl.DateTimeFormat("en-PH", {
          month: "short",
          day: "numeric",
          year: "numeric"
        }).format(new Date(compIso));
        return (
          <VirtualFinisherCard
            pass={{
              ...pass,
              display_nickname: displayNickname.trim() || null,
              leaderboard_visibility: leaderboardVisibility
            }}
            earnedBadges={computeTrophyBadges({
              logs,
              verifiedKm,
              targetKm,
              finisherVerified
            })}
            verifiedKm={verifiedKm}
            targetKm={targetKm}
            elapsedTime={
              totalSeconds > 0 ? formatSecondsToHms(totalSeconds) : "—"
            }
            avgPace={avgPaceSecs > 0 ? formatPace(avgPaceSecs) : "—"}
            completionDate={compDate}
          />
        );
      })()}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          {success}
        </div>
      )}

      {/* Submit Run Log Form */}
      <div className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display font-bold text-xl text-slate-900">
              Submit Run Log
            </h4>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <Lock className="w-3.5 h-3.5" />
              Proof screenshots are stored privately — visible only to you and the event organizer.
            </p>
          </div>
        </div>

        {pastGrace ? (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-sm font-semibold text-amber-900">
            The run submission window (including grace days) has closed for this challenge.
          </div>
        ) : (
          <form onSubmit={handleSubmitRunLog} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Run Date *
              </label>
              <input
                type="date"
                required
                min={minRunDate}
                max={maxRunDate}
                value={runDate}
                onChange={(e) => setRunDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              {(challengeStartLabel || challengeEndLabel || graceDateLabel) && (
                <p className="text-[11px] text-slate-500 mt-1">
                  {challengeStartLabel && challengeEndLabel
                    ? `Log runs completed within the challenge window (${challengeStartLabel} – ${challengeEndLabel}).`
                    : "Log runs completed within the challenge window."}
                  {graceDateLabel
                    ? ` Proof uploads accepted until ${graceDateLabel}.`
                    : ""}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Distance (km) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.1"
                required
                placeholder="e.g. 5.25"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Elapsed Time *
              </label>
              <div className="flex items-end gap-1.5">
                <div className="flex-1 min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center mb-0.5">
                    HRS
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="00"
                    aria-label="Hours"
                    value={elapsedHrs}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                      setElapsedHrs(digits);
                      if (digits.length === 2) {
                        minInputRef.current?.focus();
                      }
                    }}
                    className="w-full px-2 py-2 rounded-xl border border-slate-300 text-sm text-center font-semibold tabular-nums"
                  />
                </div>
                <span className="pb-2 text-slate-400 font-bold text-base select-none">:</span>
                <div className="flex-1 min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center mb-0.5">
                    MIN
                  </span>
                  <input
                    ref={minInputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="32"
                    aria-label="Minutes"
                    value={elapsedMin}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                      setElapsedMin(digits);
                      if (digits.length === 2) {
                        secInputRef.current?.focus();
                      }
                    }}
                    className="w-full px-2 py-2 rounded-xl border border-slate-300 text-sm text-center font-semibold tabular-nums"
                  />
                </div>
                <span className="pb-2 text-slate-400 font-bold text-base select-none">:</span>
                <div className="flex-1 min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center mb-0.5">
                    SEC
                  </span>
                  <input
                    ref={secInputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="15"
                    aria-label="Seconds"
                    value={elapsedSec}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                      setElapsedSec(digits);
                    }}
                    className="w-full px-2 py-2 rounded-xl border border-slate-300 text-sm text-center font-semibold tabular-nums"
                  />
                </div>
              </div>
              {(() => {
                const dist = Number.parseFloat(distanceKm);
                const hrs = Number.parseInt(elapsedHrs || "0", 10) || 0;
                const mins = Number.parseInt(elapsedMin || "0", 10) || 0;
                const secs = Number.parseInt(elapsedSec || "0", 10) || 0;
                const invalidPart = mins > 59 || secs > 59;
                if (invalidPart) {
                  return (
                    <p className="text-[11px] font-semibold text-rose-700 mt-1">
                      Minutes and seconds must be 00–59.
                    </p>
                  );
                }
                const totalSeconds = hrs * 3600 + mins * 60 + secs;
                if (Number.isFinite(dist) && dist > 0 && totalSeconds > 0) {
                  const paceSec = totalSeconds / dist;
                  const pMin = Math.floor(Math.round(paceSec) / 60);
                  const pSec = Math.round(paceSec) % 60;
                  const paceLabel = `${pMin}:${String(pSec).padStart(2, "0")} /km`;
                  const suspicious = paceSec < 150 || paceSec > 1800;
                  return (
                    <div className="mt-1.5 space-y-1">
                      <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
                        Estimated Pace:{" "}
                        <span className="text-track-700 font-bold">{paceLabel}</span>
                      </p>
                      {suspicious && (
                        <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                          Double-check your hours, minutes &amp; seconds.
                        </p>
                      )}
                    </div>
                  );
                }
                return (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Leave <span className="font-semibold">HRS</span> blank for runs under 1 hour (e.g. MIN <span className="font-mono font-semibold text-slate-700">32</span>, SEC <span className="font-mono font-semibold text-slate-700">00</span>).
                  </p>
                );
              })()}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tracking App *
              </label>
              <select
                value={sourceApp}
                onChange={(e) => setSourceApp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {ALLOWED_VIRTUAL_APPS.filter((app) => app !== "Treadmill").map(
                  (app) => (
                    <option key={app} value={app}>
                      {app}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Activity URL (optional — Strava / Garmin link)
              </label>
              <input
                type="url"
                placeholder="https://www.strava.com/activities/..."
                value={activityUrl}
                onChange={(e) => setActivityUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isTreadmill}
                onChange={(e) => setIsTreadmill(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-track-600"
              />
              This was a treadmill run
            </label>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Proof Screenshot * (private upload)
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-track-500 bg-paper-50 cursor-pointer text-xs font-bold text-slate-700">
                <Upload className="w-4 h-4 text-track-700" />
                {proofFile ? proofFile.name : "Tap to attach run screenshot (JPG/PNG)"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="sm:col-span-2 space-y-2">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer leading-snug">
                <input
                  type="checkbox"
                  required
                  checked={integrityAccepted}
                  onChange={(e) => setIntegrityAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-track-600 shrink-0"
                />
                <span>
                  I confirm this is my own unedited activity within the event window and agree to the{" "}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowIntegrityRules((prev) => !prev);
                    }}
                    className="font-semibold text-track-700 underline hover:text-track-800 inline text-left"
                  >
                    Submission Integrity &amp; Verification Rules
                  </button>
                  .
                </span>
              </label>
              <VirtualIntegrityRulesAccordion
                open={showIntegrityRules}
                onOpenChange={setShowIntegrityRules}
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <button
                type="submit"
                disabled={submittingLog || !integrityAccepted}
                className="w-full py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white font-bold text-sm transition-colors disabled:opacity-50"
              >
                {submittingLog ? "Uploading proof..." : "Submit Run Log for Review"}
              </button>
              <p className="rounded-xl bg-track-50/70 border border-track-200/80 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                Runs are reviewed daily on or before{" "}
                <strong className="text-track-900 font-semibold">11:59 PM PHT</strong>{" "}
                for the{" "}
                <strong className="text-track-900 font-semibold">6:00 AM Daily Recap</strong>.
                Late uploads still count and appear in the next day&apos;s update. You can still check the live leaderboard anytime.
              </p>
            </div>
          </form>
        )}

        {/* Submitted logs list */}
        <div className="pt-3 border-t border-paper-200 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Your Submitted Runs ({logs.length})
          </p>
          {loadingLogs ? (
            <p className="text-xs text-slate-500">Loading submitted logs...</p>
          ) : logs.length === 0 ? (
            <p className="text-xs text-slate-500">No runs submitted yet.</p>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl bg-paper-50 border border-paper-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 tabular-nums">
                      {log.run_date} · {Number(log.distance_km).toFixed(2)} km ·{" "}
                      {formatSecondsToHms(log.elapsed_seconds)} ({formatPace(Number(log.pace_seconds_per_km))})
                    </p>
                    <p className="text-slate-500">
                      {log.source_app}
                      {log.is_treadmill ? " · Treadmill" : ""}
                    </p>
                    {log.status === "pending" && (
                      <p className="text-[11px] text-amber-800/90 mt-0.5">
                        Pending daily review (on or before 11:00 PM PHT).
                      </p>
                    )}
                    {log.status === "rejected" && log.rejection_reason && (
                      <p className="text-rose-700 font-semibold mt-0.5">
                        Reason: {log.rejection_reason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {log.status !== "rejected" && (
                      <button
                        type="button"
                        onClick={() =>
                          setCardModal({ mode: "checkin", runLog: log })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-track-300 text-track-800 hover:bg-track-50 font-bold transition-colors"
                      >
                        <Camera className="w-3 h-3 text-track-700" />
                        Check-In Card
                      </button>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold capitalize ${
                        log.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : log.status === "rejected"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {log.status === "approved" ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : log.status === "rejected" ? (
                        <XCircle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {log.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Self-Serve Upgrade to Finisher Kit Card */}
      {canUpgrade && preorderNotOpenYet ? (
        <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShoppingBag className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-display font-bold text-xl text-indigo-950">
                Upgrade to Physical Finisher Kit
              </h4>
            </div>
          </div>

          {entitlementImages.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {entitlementImages.map((img, idx) => (
                <a
                  key={`${img.image_url}-${idx}`}
                  href={img.image_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-indigo-200 bg-white shadow-sm hover:ring-2 hover:ring-indigo-500 transition-all shrink-0"
                  title={img.label || "View concept preview"}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.image_url}
                    alt={img.label || "Finisher kit concept preview"}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  {img.label && (
                    <span className="absolute inset-x-0 bottom-0 bg-abyss/75 text-white text-[10px] font-semibold px-1 py-0.5 truncate text-center">
                      {img.label}
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}

          <p className="text-[11px] text-indigo-900/90">
            Designs shown (if any) are concept visualizations only. Final medal &amp; finisher shirt proof and batch confirmation will be announced mid-January 2027.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-white border border-indigo-200 px-3.5 py-2.5">
              <p className="text-xs font-bold text-indigo-950">
                Medal Only — {formatPhp(medalPrice)} + shipping
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Physical finisher medal
              </p>
            </div>
            <div className="rounded-xl bg-white border border-indigo-200 px-3.5 py-2.5">
              <p className="text-xs font-bold text-indigo-950">
                Medal + Finisher Shirt — {formatPhp(medalShirtPrice)} + shipping
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Physical medal &amp; dri-fit finisher shirt
              </p>
            </div>
          </div>

          {(() => {
            const regionRates = SHIPPING_REGIONS.map((r) =>
              getShippingRateForRegion(pass.shipping_rates_json, r)
            ).filter((fee) => Number.isFinite(fee) && fee >= 0);
            const minShippingFee =
              regionRates.length > 0 ? Math.min(...regionRates) : null;
            return minShippingFee !== null ? (
              <p className="text-[11px] font-medium text-indigo-900/80">
                Shipping from {formatPhp(minShippingFee)} (calculated by region once pre-orders open).
              </p>
            ) : null;
          })()}

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs font-semibold text-amber-900">
            Pre-orders open{preorderOpenLabel ? ` on ${preorderOpenLabel}` : " soon"}. Keep logging your runs — GCash payment details and kit selection will appear here automatically once pre-orders launch.
          </div>
        </div>
      ) : canUpgrade ? (
        <form
          onSubmit={handleSubmitUpgrade}
          className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <ShoppingBag className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-display font-bold text-xl text-indigo-950">
                Upgrade to Physical Finisher Kit
              </h4>
              <p className="text-xs text-indigo-900">
                Lock in your physical finisher medal (or medal + shirt bundle) before pre-order closes.
              </p>
            </div>
          </div>

          {entitlementImages.length > 0 && (
            <div className="flex flex-wrap gap-2.5">
              {entitlementImages.map((img, idx) => (
                <a
                  key={`${img.image_url}-${idx}`}
                  href={img.image_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-indigo-200 bg-white shadow-sm hover:ring-2 hover:ring-indigo-500 transition-all shrink-0"
                  title={img.label || "View concept preview"}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.image_url}
                    alt={img.label || "Finisher kit concept preview"}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  {img.label && (
                    <span className="absolute inset-x-0 bottom-0 bg-abyss/75 text-white text-[10px] font-semibold px-1 py-0.5 truncate text-center">
                      {img.label}
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}

          <p className="text-[11px] text-indigo-800/80">
            Designs shown (if any) are concept visualizations only. Final medal &amp; finisher shirt proof and batch confirmation will be announced mid-January 2027.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label
              className={`rounded-xl border p-3 cursor-pointer text-xs ${
                upgradeTier === "medal_only"
                  ? "bg-white border-indigo-600 ring-1 ring-indigo-600"
                  : "bg-white/70 border-indigo-200"
              }`}
            >
              <input
                type="radio"
                name="upgrade_tier"
                checked={upgradeTier === "medal_only"}
                onChange={() => setUpgradeTier("medal_only")}
                className="sr-only"
              />
              <span className="block font-bold text-slate-900">Medal Only</span>
              <span className="block text-indigo-800 font-extrabold text-sm mt-0.5 tabular-nums">
                {formatPhp(medalPrice)} + shipping
              </span>
            </label>
            <label
              className={`rounded-xl border p-3 cursor-pointer text-xs ${
                upgradeTier === "medal_shirt"
                  ? "bg-white border-indigo-600 ring-1 ring-indigo-600"
                  : "bg-white/70 border-indigo-200"
              }`}
            >
              <input
                type="radio"
                name="upgrade_tier"
                checked={upgradeTier === "medal_shirt"}
                onChange={() => setUpgradeTier("medal_shirt")}
                className="sr-only"
              />
              <span className="block font-bold text-slate-900">
                Medal + Finisher Shirt
              </span>
              <span className="block text-indigo-800 font-extrabold text-sm mt-0.5 tabular-nums">
                {formatPhp(medalShirtPrice)} + shipping
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {upgradeTier === "medal_shirt" && (
              <div className="sm:col-span-2 space-y-2">
                <div className="max-w-xs">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Finisher Shirt Size *
                  </label>
                  <select
                    required
                    value={shirtSize}
                    onChange={(e) => setShirtSize(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {["XS", "S", "M", "L", "XL", "2XL"].map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>
                <details className="rounded-xl bg-white border border-indigo-200 px-3 py-2 text-xs">
                  <summary className="cursor-pointer font-bold text-indigo-900 select-none">
                    Standard PH Unisex Dri-Fit Size Chart (inches)
                  </summary>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[11px] tabular-nums">
                      <thead>
                        <tr className="border-b border-paper-200 text-slate-600">
                          <th className="py-1 pr-3 font-bold">Size</th>
                          <th className="py-1 pr-3 font-bold">Chest</th>
                          <th className="py-1 font-bold">Length</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-paper-100 text-slate-800">
                        {[
                          ["XS", '18"', '25"'],
                          ["S", '19"', '26"'],
                          ["M", '20"', '27"'],
                          ["L", '21"', '28"'],
                          ["XL", '22"', '29"'],
                          ["2XL", '23"', '30"']
                        ].map(([sz, chest, len]) => (
                          <tr key={sz}>
                            <td className="py-1 pr-3 font-bold">{sz}</td>
                            <td className="py-1 pr-3">{chest}</td>
                            <td className="py-1">{len}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Standard Asian/PH flat-lay reference (±0.5&quot; tolerance). Final sizing will be confirmed against our supplier before production.
                  </p>
                </details>
              </div>
            )}
            {canEngrave && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Medal Engraving Name (optional)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  placeholder="e.g. JUAN D. CRUZ"
                  value={engravingName}
                  onChange={(e) => setEngravingName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Shipping Region *
              </label>
              <select
                value={upgradeRegion}
                onChange={(e) => setUpgradeRegion(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {SHIPPING_REGIONS.map((region) => (
                  <option key={region} value={region}>
                    {region} (+
                    {formatPhp(
                      getShippingRateForRegion(pass.shipping_rates_json, region)
                    )}
                    )
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Shipping Address (Province, City, Brgy, Street, Postal) *
              </label>
              <textarea
                required
                rows={2}
                value={upgradeAddress}
                onChange={(e) => setUpgradeAddress(e.target.value)}
                placeholder="House #, Street, Barangay, City/Municipality, Province, Postal Code"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              />
            </div>
            {hasOrganizerGcash ? (
              <div className="sm:col-span-2 rounded-xl bg-gcash-soft border border-blue-200 p-3.5 sm:p-4 flex flex-col sm:flex-row items-center gap-4">
                {pass.gcash_qr_url && (
                  <img
                    src={pass.gcash_qr_url}
                    alt={`GCash QR for ${pass.gcash_account_name}`}
                    className="w-28 h-32 object-contain rounded-lg bg-white border border-blue-100 p-1 shrink-0"
                  />
                )}
                <div className="space-y-1.5 text-center sm:text-left min-w-0 flex-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-gcash-dark">
                    Send Exact Total via GCash
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {pass.gcash_account_name}
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="text-base font-extrabold text-gcash-dark tabular-nums">
                      {pass.gcash_number}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            (pass.gcash_number || "").replace(/\s+/g, "")
                          );
                          setCopiedGcash(true);
                          setTimeout(() => setCopiedGcash(false), 2000);
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gcash hover:bg-gcash-dark text-white text-[11px] font-bold transition-colors"
                    >
                      {copiedGcash ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedGcash ? "Copied" : "Copy #"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Exact amount:{" "}
                    <strong className="text-slate-900">
                      {formatPhp(upgradeTotalFee)}
                    </strong>
                  </p>
                </div>
              </div>
            ) : (
              <div className="sm:col-span-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs font-semibold text-amber-900">
                Medal pre-orders are not open yet. Organizer GCash payment details will appear here once pre-orders launch.
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                GCash Reference # *
              </label>
              <input
                type="text"
                required
                disabled={!hasOrganizerGcash}
                value={upgradeGcashRef}
                onChange={(e) => setUpgradeGcashRef(e.target.value)}
                placeholder="13-digit GCash Ref #"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm tabular-nums disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                GCash Receipt Screenshot *
              </label>
              <label
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-indigo-400 bg-white text-xs font-bold text-indigo-900 ${
                  hasOrganizerGcash ? "cursor-pointer" : "opacity-60 cursor-not-allowed"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                {upgradeReceipt ? upgradeReceipt.name : "Upload receipt"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={!hasOrganizerGcash}
                  className="sr-only"
                  onChange={(e) =>
                    setUpgradeReceipt(e.target.files?.[0] ?? null)
                  }
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-200">
            <p className="text-sm font-bold text-indigo-950 tabular-nums">
              Total: {formatPhp(upgradeTotalFee)}{" "}
              <span className="text-xs font-normal text-indigo-800">
                ({formatPhp(upgradeItemFee)} + {formatPhp(upgradeShippingFee)}{" "}
                {upgradeRegion} shipping)
              </span>
            </p>
            <button
              type="submit"
              disabled={submittingUpgrade || !hasOrganizerGcash}
              className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {!hasOrganizerGcash
                ? "Pre-Orders Not Open Yet"
                : submittingUpgrade
                  ? "Submitting..."
                  : "Submit Upgrade Request"}
            </button>
          </div>
        </form>
      ) : null}

      {cardModal && (
        <VirtualCheckInCardModal
          open={true}
          onClose={() => setCardModal(null)}
          mode={cardModal.mode}
          pass={{
            ...pass,
            display_nickname: displayNickname.trim() || null,
            leaderboard_visibility: leaderboardVisibility
          }}
          verifiedKm={verifiedKm}
          targetKm={targetKm}
          runLog={cardModal.runLog}
          earnedBadges={computeTrophyBadges({
            logs,
            verifiedKm,
            targetKm,
            finisherVerified
          })}
          totalElapsedSeconds={logs
            .filter((l) => l.status === "approved")
            .reduce((sum, l) => sum + Number(l.elapsed_seconds ?? 0), 0)}
        />
      )}
    </section>
  );
}
