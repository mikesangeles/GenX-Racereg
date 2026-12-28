import type {
  EventRecord,
  RegistrationRecord,
  ShippingRatesMap
} from "@/lib/types";

export const DEFAULT_SHIPPING_RATES: ShippingRatesMap = {
  NCR: 100,
  Luzon: 100,
  Visayas: 120,
  Mindanao: 130,
  Island: 150
};

export const SHIPPING_REGIONS = [
  "NCR",
  "Luzon",
  "Visayas",
  "Mindanao",
  "Island"
] as const;

export const ALLOWED_VIRTUAL_APPS = [
  "Strava",
  "Garmin",
  "Nike Run Club",
  "Apple Health",
  "Treadmill",
  "Other"
] as const;

export const FAST_PACE_THRESHOLD_SEC_PER_KM = 150; // 2:30/km

export function normalizeShippingRates(input: unknown): ShippingRatesMap {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ...DEFAULT_SHIPPING_RATES };
  }
  const obj = input as Record<string, unknown>;
  const out: ShippingRatesMap = {};
  for (const region of SHIPPING_REGIONS) {
    const val = Number(obj[region]);
    out[region] =
      Number.isFinite(val) && val >= 0 ? val : DEFAULT_SHIPPING_RATES[region];
  }
  for (const [k, v] of Object.entries(obj)) {
    if (!(k in out)) {
      const val = Number(v);
      if (Number.isFinite(val) && val >= 0) out[k] = val;
    }
  }
  return out;
}

export function getShippingRateForRegion(
  rates: ShippingRatesMap | undefined | null,
  region: string
): number {
  const normalized = normalizeShippingRates(rates);
  const key = region.trim();
  if (key && typeof normalized[key] === "number") return normalized[key];
  return normalized.NCR ?? DEFAULT_SHIPPING_RATES.NCR;
}

export function parseTargetKm(
  distanceLabel?: string | null,
  categoryName?: string | null
): number {
  const source = (distanceLabel || categoryName || "").trim();
  const match = source.match(/(\d+(?:\.\d+)?)/);
  if (match) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > 0) return val;
  }
  return 10;
}

export function parseHmsToSeconds(hms: string): number {
  const parts = hms
    .trim()
    .split(":")
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) {
    return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  if (parts.length === 2) {
    return Math.round(parts[0] * 60 + parts[1]);
  }
  if (parts.length === 1) {
    return Math.round(parts[0] * 60);
  }
  return 0;
}

export function formatSecondsToHms(totalSeconds: number): string {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatPace(paceSecPerKm: number): string {
  if (!Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) return "—";
  const rounded = Math.round(paceSecPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, "0")}/km`;
}

export function computeGraceDeadlineIso(
  challengeEndDate?: string | null,
  graceDays?: number | null
): string | null {
  if (!challengeEndDate) return null;
  const endMs = Date.parse(challengeEndDate);
  if (!Number.isFinite(endMs)) return null;
  const days = Math.max(0, Number(graceDays ?? 3) || 0);
  return new Date(endMs + days * 86400000).toISOString();
}

export function isPastGraceWindow(
  challengeEndDate?: string | null,
  graceDays?: number | null
): boolean {
  const deadline = computeGraceDeadlineIso(challengeEndDate, graceDays);
  if (!deadline) return false;
  return Date.now() > Date.parse(deadline);
}

export function formatLeaderboardDisplayName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "Runner";
  const parts = trimmed.split(/\s+/);
  if (parts.length > 1) {
    const first = parts[0];
    const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
    return `${first} ${lastInitial}.`;
  }
  return `${trimmed.charAt(0)}***`;
}

export function formatPublicRunnerName(
  fullName: string,
  nickname?: string | null,
  visibility?: string | null
): string {
  const cleanFull = String(fullName ?? "").trim();
  const cleanNick = String(nickname ?? "").trim();
  const vis = String(visibility ?? "first_last_initial");

  if (vis === "anonymous") {
    const first = (cleanFull || cleanNick || "R").charAt(0).toUpperCase();
    return `${first}***`;
  }
  if (vis === "full_name" && cleanFull) {
    return cleanFull;
  }
  if (vis === "nickname" && cleanNick) {
    return cleanNick;
  }
  return formatLeaderboardDisplayName(cleanFull || cleanNick);
}

const PLACEHOLDER_CLUB_NAMES = new Set([
  "na",
  "n/a",
  "n / a",
  "none",
  "nil",
  "-",
  "--",
  "no club",
  "no team",
  "null"
]);

export function isPlaceholderClubName(raw?: string | null): boolean {
  const cleaned = String(raw ?? "").trim().toLowerCase();
  if (!cleaned) return true;
  return PLACEHOLDER_CLUB_NAMES.has(cleaned);
}

export interface OverachieverBadge {
  bonusKm: number;
  pct: number;
  tier: "Double Down (200%+)" | "1.5x Finisher (150%+)" | "Beyond Target (110%+)" | null;
  shortLabel: "Double Down" | "1.5x Finisher" | "Beyond Target" | null;
  tone: "gold" | "aqua";
}

export function computeOverachieverBadge(
  verifiedKm: number,
  targetKm: number,
  finisherVerified: boolean
): OverachieverBadge | null {
  if (!finisherVerified) return null;
  const safeTarget = Math.max(0, Number(targetKm) || 0);
  const safeVerified = Math.max(0, Number(verifiedKm) || 0);
  if (safeTarget <= 0 || safeVerified <= safeTarget) return null;

  const bonusKm = Math.round((safeVerified - safeTarget) * 100) / 100;
  if (bonusKm <= 0) return null;

  const pct = safeVerified / safeTarget;
  if (pct >= 2.0) {
    return {
      bonusKm,
      pct,
      tier: "Double Down (200%+)",
      shortLabel: "Double Down",
      tone: "gold"
    };
  }
  if (pct >= 1.5) {
    return {
      bonusKm,
      pct,
      tier: "1.5x Finisher (150%+)",
      shortLabel: "1.5x Finisher",
      tone: "gold"
    };
  }
  if (pct >= 1.1) {
    return {
      bonusKm,
      pct,
      tier: "Beyond Target (110%+)",
      shortLabel: "Beyond Target",
      tone: "aqua"
    };
  }
  return {
    bonusKm,
    pct,
    tier: null,
    shortLabel: null,
    tone: "aqua"
  };
}

export interface AidStationMilestone {
  pct: 25 | 50 | 75 | 100;
  label: string;
  thresholdKm: number;
  unlocked: boolean;
  remainingKm: number;
}

export function computeAidStationMilestones(
  verifiedKm: number,
  targetKm: number
): AidStationMilestone[] {
  const safeTarget = Math.max(1, Number(targetKm) || 1);
  const safeVerified = Math.max(0, Number(verifiedKm) || 0);
  const specs: Array<{ pct: 25 | 50 | 75 | 100; label: string }> = [
    { pct: 25, label: "First Stride" },
    { pct: 50, label: "Halfway There" },
    { pct: 75, label: "Final Stretch" },
    { pct: 100, label: "Verified Finisher" }
  ];
  return specs.map(({ pct, label }) => {
    const thresholdKm = Math.round((safeTarget * pct) / 100 * 100) / 100;
    const unlocked = safeVerified + 0.0001 >= thresholdKm;
    const remainingKm = unlocked
      ? 0
      : Math.max(0, Math.round((thresholdKm - safeVerified) * 100) / 100);
    return { pct, label, thresholdKm, unlocked, remainingKm };
  });
}

export interface EffortBadge {
  id: "day_one" | "hat_trick" | "treadmill_grit";
  label: string;
  description: string;
}

export function computeEffortBadges(
  logs: Array<{
    status: string;
    run_date: string;
    is_treadmill?: boolean;
    source_app?: string;
  }>,
  challengeStartDate?: string | null
): EffortBadge[] {
  const approved = logs.filter((l) => l.status === "approved");
  if (approved.length === 0) return [];

  const earned: EffortBadge[] = [];

  // 1. Day-1 Starter: at least 1 approved run within first 48h of challenge_start_date
  if (challengeStartDate) {
    const startMs = Date.parse(challengeStartDate);
    if (Number.isFinite(startMs)) {
      const startDayStart = new Date(challengeStartDate);
      startDayStart.setUTCHours(0, 0, 0, 0);
      const windowEndMs = startDayStart.getTime() + 48 * 3600 * 1000;
      const hasDayOne = approved.some((l) => {
        const dMs = Date.parse(`${l.run_date}T00:00:00Z`);
        return (
          Number.isFinite(dMs) &&
          dMs >= startDayStart.getTime() - 24 * 3600 * 1000 &&
          dMs <= windowEndMs
        );
      });
      if (hasDayOne) {
        earned.push({
          id: "day_one",
          label: "Day-1 Starter",
          description: "Logged an approved run within the first 48 hours of challenge start."
        });
      }
    }
  }

  // 2. Hat-Trick: 3+ approved runs within any 7-day rolling window
  const timestamps = approved
    .map((l) => Date.parse(`${l.run_date}T00:00:00Z`))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
  let hasHatTrick = false;
  const sevenDaysMs = 7 * 86400 * 1000;
  for (let i = 0; i + 2 < timestamps.length; i += 1) {
    if (timestamps[i + 2] - timestamps[i] <= sevenDaysMs) {
      hasHatTrick = true;
      break;
    }
  }
  if (hasHatTrick) {
    earned.push({
      id: "hat_trick",
      label: "Hat-Trick",
      description: "Logged 3+ approved runs within a 7-day rolling window."
    });
  }

  // 3. Treadmill Grit: at least 1 approved treadmill run
  const hasTreadmill = approved.some(
    (l) => Boolean(l.is_treadmill) || /treadmill/i.test(String(l.source_app ?? ""))
  );
  if (hasTreadmill) {
    earned.push({
      id: "treadmill_grit",
      label: "Treadmill Grit",
      description: "Completed at least 1 approved treadmill run."
    });
  }

  return earned;
}

export interface CountdownState {
  phase: "before" | "active" | "grace" | "ended";
  label: string;
}

export function computeCountdownState(
  challengeStartDate?: string | null,
  challengeEndDate?: string | null,
  graceDays?: number | null,
  nowMs: number = Date.now()
): CountdownState | null {
  const startMs = challengeStartDate ? Date.parse(challengeStartDate) : NaN;
  const endMs = challengeEndDate ? Date.parse(challengeEndDate) : NaN;
  if (!Number.isFinite(startMs) && !Number.isFinite(endMs)) return null;

  const days = Math.max(0, Number(graceDays ?? 3) || 0);
  const graceEndMs = Number.isFinite(endMs) ? endMs + days * 86400000 : NaN;

  const formatDhm = (diffMs: number, includeMinutes: boolean) => {
    const totalSec = Math.max(0, Math.floor(diffMs / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    return includeMinutes ? `${d}d ${h}h ${m}m` : `${d}d ${h}h`;
  };

  if (Number.isFinite(startMs) && nowMs < startMs) {
    return {
      phase: "before",
      label: `Gun Start in ${formatDhm(startMs - nowMs, true)}`
    };
  }
  if (Number.isFinite(endMs) && nowMs <= endMs) {
    return {
      phase: "active",
      label: `Challenge Ends in ${formatDhm(endMs - nowMs, false)}`
    };
  }
  if (Number.isFinite(graceEndMs) && nowMs <= graceEndMs) {
    return {
      phase: "grace",
      label: `Final Proof Cutoff in ${formatDhm(graceEndMs - nowMs, false)}`
    };
  }
  return {
    phase: "ended",
    label: "Challenge Completed"
  };
}

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSupplierOrderCsv(
  event: EventRecord,
  registrations: RegistrationRecord[]
): string {
  const active = registrations.filter((r) => r.status === "approved");
  const lines: string[] = [];

  lines.push(["Event", event.title].map(csvCell).join(","));
  lines.push(["Generated At", new Date().toISOString()].map(csvCell).join(","));
  lines.push("");

  // Section 1: Category / Tier Summary
  lines.push("=== CATEGORY & REWARD TIER SUMMARY ===");
  lines.push(["Category", "Reward Tier", "Count"].map(csvCell).join(","));
  const tierCounts = new Map<string, number>();
  for (const r of active) {
    const key = `${r.category_name ?? ""}|||${r.reward_tier ?? "standard"}`;
    tierCounts.set(key, (tierCounts.get(key) ?? 0) + 1);
  }
  for (const [key, count] of Array.from(tierCounts.entries()).sort()) {
    const [cat, tier] = key.split("|||");
    lines.push([cat, tier, count].map(csvCell).join(","));
  }
  lines.push("");

  // Section 2: Shirt Size Matrix
  lines.push("=== SHIRT SIZE MATRIX (PHYSICAL TIERS) ===");
  lines.push(["Size", "Singlet / Primary Count", "Finisher Shirt Count"].map(csvCell).join(","));
  const primaryCounts = new Map<string, number>();
  const finisherCounts = new Map<string, number>();
  for (const r of active) {
    if (r.reward_tier === "digital_free") continue;
    const pSize = r.shirt_size_code || "Unspecified";
    primaryCounts.set(pSize, (primaryCounts.get(pSize) ?? 0) + 1);
    if (r.finisher_shirt_size) {
      finisherCounts.set(
        r.finisher_shirt_size,
        (finisherCounts.get(r.finisher_shirt_size) ?? 0) + 1
      );
    }
  }
  const allSizes = Array.from(
    new Set([...primaryCounts.keys(), ...finisherCounts.keys()])
  ).sort();
  for (const size of allSizes) {
    lines.push(
      [size, primaryCounts.get(size) ?? 0, finisherCounts.get(size) ?? 0]
        .map(csvCell)
        .join(",")
    );
  }
  lines.push("");

  // Section 3: Medal Engraving Names
  lines.push("=== MEDAL ENGRAVING NAMES ===");
  lines.push(
    ["Registration Code", "Full Name", "Category", "Reward Tier", "Engraving Name", "Finisher Verified"]
      .map(csvCell)
      .join(",")
  );
  for (const r of active) {
    if (r.engraving_name?.trim()) {
      lines.push(
        [
          r.registration_code,
          r.full_name,
          r.category_name ?? "",
          r.reward_tier ?? "standard",
          r.engraving_name.trim(),
          r.virtual_finisher_verified ? "Yes" : "No"
        ]
          .map(csvCell)
          .join(",")
      );
    }
  }

  return lines.join("\n");
}

export function buildCourierWaybillCsv(
  registrations: RegistrationRecord[]
): string {
  const headers = [
    "Registration Code",
    "Recipient Name",
    "Mobile",
    "Full Shipping Address",
    "Region",
    "Item Tier",
    "Category",
    "Singlet Size",
    "Finisher Shirt Size",
    "Engraving Name",
    "Fulfillment Status",
    "Courier",
    "Tracking Number"
  ];

  const rows = registrations
    .filter(
      (r) =>
        r.status === "approved" &&
        r.reward_tier !== "digital_free" &&
        Boolean((r.shipping_address ?? "").trim())
    )
    .map((r) =>
      [
        r.registration_code,
        r.full_name,
        r.phone,
        r.shipping_address ?? "",
        r.shipping_region ?? "",
        r.reward_tier ?? "standard",
        r.category_name ?? "",
        r.shirt_size_code ?? "",
        r.finisher_shirt_size ?? "",
        r.engraving_name ?? "",
        r.fulfillment_status ?? "none",
        r.courier ?? "",
        r.tracking_number ?? ""
      ]
        .map(csvCell)
        .join(",")
    );

  return [headers.map(csvCell).join(","), ...rows].join("\n");
}

export const FULFILLMENT_STATUS_LABELS: Record<string, string> = {
  none: "None",
  awaiting_upgrade_payment: "Awaiting Upgrade Payment",
  preorder_paid: "Pre-order Paid",
  in_production: "In Production",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered"
};
