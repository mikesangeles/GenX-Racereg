import type {
  EventRecord,
  RegistrationRecord,
  ShippingRatesMap,
  VirtualRunLogRecord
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
  image: string | null;
}

export function computeOverachieverBadge(
  verifiedKm: number,
  targetKm: number,
  finisherVerified: boolean
): OverachieverBadge | null {
  if (!finisherVerified) return null;
  const safeTarget = Math.max(0, Number(targetKm) || 0);
  const safeVerified = Math.max(0, Number(verifiedKm) || 0);
  if (safeTarget <= 0 || !Number.isFinite(safeVerified) || safeVerified <= safeTarget) {
    return null;
  }

  const bonusKm = Math.round((safeVerified - safeTarget) * 100) / 100;
  if (bonusKm <= 0) return null;

  const pct = safeVerified / safeTarget;
  if (pct >= 2.0) {
    return {
      bonusKm,
      pct,
      tier: "Double Down (200%+)",
      shortLabel: "Double Down",
      tone: "gold",
      image: "/assets/genx-2027/badges/badge-double-down-200.webp"
    };
  }
  if (pct >= 1.5) {
    return {
      bonusKm,
      pct,
      tier: "1.5x Finisher (150%+)",
      shortLabel: "1.5x Finisher",
      tone: "gold",
      image: "/assets/genx-2027/badges/badge-1-5x-finisher-150.webp"
    };
  }
  if (pct >= 1.1) {
    return {
      bonusKm,
      pct,
      tier: "Beyond Target (110%+)",
      shortLabel: "Beyond Target",
      tone: "aqua",
      image: "/assets/genx-2027/badges/badge-beyond-target-110.webp"
    };
  }
  return {
    bonusKm,
    pct,
    tier: null,
    shortLabel: null,
    tone: "aqua",
    image: null
  };
}

export interface TrophyBadge {
  id:
    | "first_stride"
    | "day_one_opener"
    | "single_run_10k"
    | "seven_day_streak"
    | "weekend_warrior"
    | "all_month_strong"
    | "beyond_target_110"
    | "finisher_150"
    | "double_down_200";
  title: string;
  image: string;
  rule: string;
  earned: boolean;
  hint: string;
  tone: "aqua" | "gold";
}

function toUtcDayIndex(isoDate: string): number | null {
  const m = String(isoDate ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const ms = Date.UTC(y, mo, d);
  if (!Number.isFinite(ms)) return null;
  return Math.floor(ms / 86400000);
}

/**
 * Computes the current consecutive calendar-day streak ending today or yesterday
 * (Asia/Manila date) strictly from approved run_date values (YYYY-MM-DD).
 */
export function computeCurrentStreak(runDates: string[]): number {
  const uniqueDays = new Set<number>();
  for (const d of runDates) {
    const idx = toUtcDayIndex(d);
    if (idx !== null) uniqueDays.add(idx);
  }
  if (uniqueDays.size === 0) return 0;

  const todayPht = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Manila"
  });
  const todayIdx = toUtcDayIndex(todayPht);
  if (todayIdx === null) return 0;

  let cursor = uniqueDays.has(todayIdx)
    ? todayIdx
    : uniqueDays.has(todayIdx - 1)
      ? todayIdx - 1
      : null;

  if (cursor === null) return 0;

  let streak = 0;
  while (uniqueDays.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

/**
 * Computes the 9 Collectible Trophy Case badges backed by existing data.
 * Parked cleanly (no DB columns added): Dawn Patrol, Night Owl (no run time-of-day),
 * Founding 100 (no global event reg rank on /pass), Club Carrier (no club_name on /pass).
 */
export function computeTrophyBadges(params: {
  logs: Array<{
    status: string;
    run_date: string;
    distance_km: number;
  }>;
  verifiedKm: number;
  targetKm: number;
  finisherVerified: boolean;
}): TrophyBadge[] {
  const approved = (params.logs ?? []).filter((l) => l.status === "approved");
  const safeTarget = Number.isFinite(params.targetKm) && params.targetKm > 0 ? params.targetKm : 0;
  const safeVerified = Number.isFinite(params.verifiedKm) && params.verifiedKm > 0 ? params.verifiedKm : 0;
  const ratio = safeTarget > 0 ? safeVerified / safeTarget : 0;

  // 1. First Stride
  const firstStride = approved.length >= 1;

  // 2. Day One Opener (approved run dated 2027-01-01)
  const dayOneOpener = approved.some((l) => String(l.run_date ?? "").startsWith("2027-01-01"));

  // 3. 10K+ Single Run
  const maxSingle = approved.reduce(
    (max, l) => Math.max(max, Number(l.distance_km) || 0),
    0
  );
  const single10k = maxSingle >= 10;

  // Unique approved calendar day indices
  const dayIndices = Array.from(
    new Set(
      approved
        .map((l) => toUtcDayIndex(l.run_date))
        .filter((d): d is number => d !== null)
    )
  ).sort((a, b) => a - b);
  const daySet = new Set(dayIndices);

  // 4. 7-Day Streak
  let bestStreak = 0;
  let currentStreak = 0;
  for (let i = 0; i < dayIndices.length; i += 1) {
    if (i > 0 && dayIndices[i] === dayIndices[i - 1] + 1) {
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }
    if (currentStreak > bestStreak) bestStreak = currentStreak;
  }
  const sevenDayStreak = bestStreak >= 7;

  // 5. Weekend Warrior (both Saturday & Sunday in the same weekend)
  let weekendWarrior = false;
  for (const dIdx of dayIndices) {
    const dow = new Date(dIdx * 86400000).getUTCDay(); // 6 = Sat, 0 = Sun
    if (dow === 6 && daySet.has(dIdx + 1)) {
      weekendWarrior = true;
      break;
    }
  }

  // 6. All-Month Strong (Jan 1–7, 8–14, 15–21, 22–31, 2027)
  const janWeeks = new Set<number>();
  for (const l of approved) {
    const m = String(l.run_date ?? "").trim().match(/^2027-01-(\d{2})/);
    if (!m) continue;
    const day = Number(m[1]);
    if (day >= 1 && day <= 7) janWeeks.add(1);
    else if (day >= 8 && day <= 14) janWeeks.add(2);
    else if (day >= 15 && day <= 21) janWeeks.add(3);
    else if (day >= 22 && day <= 31) janWeeks.add(4);
  }
  const allMonthStrong = janWeeks.size === 4;

  // 7–9. Overachiever tiers
  const beyond110 = Boolean(params.finisherVerified) && ratio >= 1.1;
  const finisher150 = Boolean(params.finisherVerified) && ratio >= 1.5;
  const doubleDown200 = Boolean(params.finisherVerified) && ratio >= 2.0;

  return [
    {
      id: "first_stride",
      title: "1st Run",
      image: "/assets/genx-2027/badges/badge-first-stride.webp",
      rule: "Log at least 1 approved run.",
      earned: firstStride,
      hint: firstStride ? "Unlocked!" : "Submit your first run to unlock.",
      tone: "aqua"
    },
    {
      id: "day_one_opener",
      title: "Day One Opener",
      image: "/assets/genx-2027/badges/badge-day-one-opener.webp",
      rule: "Log an approved run dated Jan 1, 2027.",
      earned: dayOneOpener,
      hint: dayOneOpener ? "Unlocked!" : "Run on Jan 1, 2027 to unlock.",
      tone: "aqua"
    },
    {
      id: "single_run_10k",
      title: "10K+ Single Run",
      image: "/assets/genx-2027/badges/badge-single-run-10k.webp",
      rule: "Complete a single approved run of 10 km or more.",
      earned: single10k,
      hint: single10k
        ? `Unlocked! (Best: ${maxSingle.toFixed(1)} km)`
        : maxSingle > 0
          ? `Best so far: ${maxSingle.toFixed(1)} / 10 km`
          : "Log a 10+ km single run.",
      tone: "aqua"
    },
    {
      id: "seven_day_streak",
      title: "7-Day Streak",
      image: "/assets/genx-2027/badges/badge-7-day-streak.webp",
      rule: "Approved runs on 7 consecutive calendar days.",
      earned: sevenDayStreak,
      hint: sevenDayStreak
        ? `Unlocked! (${bestStreak}-day streak)`
        : `Best streak: ${bestStreak} / 7 days`,
      tone: "aqua"
    },
    {
      id: "weekend_warrior",
      title: "Weekend Warrior",
      image: "/assets/genx-2027/badges/badge-weekend-warrior.webp",
      rule: "Approved runs on both Saturday and Sunday in the same weekend.",
      earned: weekendWarrior,
      hint: weekendWarrior ? "Unlocked!" : "Log both Sat & Sun in one weekend.",
      tone: "aqua"
    },
    {
      id: "all_month_strong",
      title: "All-Month Strong",
      image: "/assets/genx-2027/badges/badge-all-month-strong.webp",
      rule: "At least 1 approved run in each of the 4 weeks of Jan 2027 (1–7, 8–14, 15–21, 22–31).",
      earned: allMonthStrong,
      hint: allMonthStrong
        ? "Unlocked! (4/4 weeks)"
        : `${janWeeks.size} / 4 January weeks logged`,
      tone: "gold"
    },
    {
      id: "beyond_target_110",
      title: "Beyond Target (110%+)",
      image: "/assets/genx-2027/badges/badge-beyond-target-110.webp",
      rule: "Verified Finisher with 110%+ of your target distance.",
      earned: beyond110,
      hint: beyond110
        ? "Unlocked!"
        : safeTarget > 0
          ? `Reach ${(safeTarget * 1.1).toFixed(1)} km verified.`
          : "Exceed your target by 10%.",
      tone: "aqua"
    },
    {
      id: "finisher_150",
      title: "1.5x Finisher (150%+)",
      image: "/assets/genx-2027/badges/badge-1-5x-finisher-150.webp",
      rule: "Verified Finisher with 150%+ of your target distance.",
      earned: finisher150,
      hint: finisher150
        ? "Unlocked!"
        : safeTarget > 0
          ? `Reach ${(safeTarget * 1.5).toFixed(1)} km verified.`
          : "Exceed your target by 50%.",
      tone: "gold"
    },
    {
      id: "double_down_200",
      title: "Double Down (200%+)",
      image: "/assets/genx-2027/badges/badge-double-down-200.webp",
      rule: "Verified Finisher with 200%+ (double!) of your target distance.",
      earned: doubleDown200,
      hint: doubleDown200
        ? "Unlocked!"
        : safeTarget > 0
          ? `Reach ${(safeTarget * 2.0).toFixed(1)} km verified.`
          : "Double your target distance.",
      tone: "gold"
    }
  ];
}

export const BADGE_PRESTIGE_ORDER: ReadonlyArray<TrophyBadge["id"]> = [
  "double_down_200",
  "finisher_150",
  "beyond_target_110",
  "seven_day_streak",
  "all_month_strong",
  "single_run_10k",
  "weekend_warrior",
  "day_one_opener",
  "first_stride"
];

export const OVERACHIEVER_BADGE_IDS = new Set<TrophyBadge["id"]>([
  "double_down_200",
  "finisher_150",
  "beyond_target_110"
]);

export function sortBadgesByPrestige(badges: TrophyBadge[]): TrophyBadge[] {
  const rank = new Map(BADGE_PRESTIGE_ORDER.map((id, idx) => [id, idx]));
  return badges
    .filter((b) => b.earned)
    .slice()
    .sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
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

function safeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const neutralized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function formatPhtFileStamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}-${hour}${get("minute")}`;
}

function formatPhtTimestamp(raw?: string | null): string {
  if (!raw) return "";
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")} ${hour}:${get("minute")} PHT`;
}

function pickMostCommonClubCasing(variants: Map<string, number>): string {
  let best = "";
  let bestCount = -1;
  for (const [label, count] of variants.entries()) {
    if (count > bestCount || (count === bestCount && label.localeCompare(best) < 0)) {
      best = label;
      bestCount = count;
    }
  }
  return best;
}

export function buildClubStandingsCsv(
  registrations: RegistrationRecord[],
  now = new Date()
): string {
  const snapshotPht = formatPhtTimestamp(now.toISOString());
  const headers = [
    "Snapshot Timestamp (PHT)",
    "Club Name",
    "Registered Members",
    "Min 3 Eligible (Yes/No)",
    "Min 5 Eligible (Yes/No)",
    "Total Approved KM",
    "Avg KM per Member",
    "100% Finishers Count",
    "Completion %"
  ];

  const map = new Map<
    string,
    {
      variants: Map<string, number>;
      memberCount: number;
      totalKm: number;
      finishersCount: number;
    }
  >();

  for (const r of registrations) {
    if (r.status !== "approved") continue;
    const cleaned = String(r.club_name ?? "").trim().replace(/\s+/g, " ");
    if (!cleaned || isPlaceholderClubName(cleaned)) continue;
    const key = cleaned.toLowerCase();
    const entry = map.get(key) ?? {
      variants: new Map<string, number>(),
      memberCount: 0,
      totalKm: 0,
      finishersCount: 0
    };
    entry.variants.set(cleaned, (entry.variants.get(cleaned) ?? 0) + 1);
    entry.memberCount += 1;
    const verifiedKm = Math.max(0, Number(r.verified_km ?? 0));
    entry.totalKm += verifiedKm;
    const targetKm = parseTargetKm(r.distance_label, r.category_name);
    if (
      Boolean(r.virtual_finisher_verified) ||
      (targetKm > 0 && verifiedKm >= targetKm)
    ) {
      entry.finishersCount += 1;
    }
    map.set(key, entry);
  }

  const clubs = Array.from(map.values())
    .map((entry) => {
      const totalKm = Math.round(entry.totalKm * 100) / 100;
      const avgKm =
        entry.memberCount > 0
          ? Math.round((totalKm / entry.memberCount) * 10) / 10
          : 0;
      const completionPct =
        entry.memberCount > 0
          ? Math.round((entry.finishersCount / entry.memberCount) * 1000) / 10
          : 0;
      return {
        label: pickMostCommonClubCasing(entry.variants),
        memberCount: entry.memberCount,
        totalKm,
        avgKm,
        finishersCount: entry.finishersCount,
        completionPct
      };
    })
    .sort(
      (a, b) =>
        b.totalKm - a.totalKm ||
        b.memberCount - a.memberCount ||
        a.label.localeCompare(b.label)
    );

  const rows = clubs.map((club) =>
    [
      snapshotPht,
      club.label,
      club.memberCount,
      club.memberCount >= 3 ? "Yes" : "No",
      club.memberCount >= 5 ? "Yes" : "No",
      club.totalKm.toFixed(2),
      club.avgKm.toFixed(1),
      club.finishersCount,
      `${club.completionPct.toFixed(1)}%`
    ]
      .map(safeCsvCell)
      .join(",")
  );

  return [headers.map(safeCsvCell).join(","), ...rows].join("\n");
}

export function buildRunLogsAuditCsv(
  logs: VirtualRunLogRecord[],
  registrations: RegistrationRecord[]
): string {
  const headers = [
    "Bib Number",
    "Club Name",
    "Category",
    "Distance Target (km)",
    "Run Date",
    "Logged Distance (km)",
    "Status",
    "Submitted At (PHT)",
    "Reviewed At (PHT)",
    "Rejection Reason"
  ];

  const regById = new Map(registrations.map((r) => [r.id, r]));

  const rows = logs.map((log) => {
    const reg = regById.get(log.registration_id);
    const categoryLabel = log.category_name || reg?.category_name || reg?.distance_label || "";
    const targetKm =
      typeof log.target_km === "number" && log.target_km > 0
        ? log.target_km
        : parseTargetKm(reg?.distance_label, categoryLabel);
    const statusLabel =
      log.status === "approved"
        ? "Approved"
        : log.status === "rejected"
          ? "Rejected"
          : "Pending";
    const clubClean = String(reg?.club_name ?? "").trim().replace(/\s+/g, " ");
    const safeClub = clubClean && !isPlaceholderClubName(clubClean) ? clubClean : "";

    return [
      reg?.bib_number ?? "",
      safeClub,
      categoryLabel,
      targetKm > 0 ? targetKm : "",
      log.run_date ?? "",
      Number(log.distance_km ?? 0).toFixed(2),
      statusLabel,
      formatPhtTimestamp(log.created_at),
      formatPhtTimestamp(log.reviewed_at),
      log.status === "rejected" ? (log.rejection_reason ?? "") : ""
    ]
      .map(safeCsvCell)
      .join(",");
  });

  return [headers.map(safeCsvCell).join(","), ...rows].join("\n");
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

export const LOCKED_CLUB_EVENT_SLUGS = new Set<string>([
  "new-year-new-me-2027"
]);

export const CLUB_EDIT_LOCKED_MESSAGE =
  "Club name editing is closed as of Jan 1, 2027.";

export const SINGLE_CLUB_VALIDATION_MESSAGE =
  "Please enter one primary club name only (no slashes, commas, or ' and ' lists).";

/**
 * Returns true if the club name contains multi-club delimiters ("/", ",", or " and ").
 * Single-club names using "&" (e.g., "Run&Verse", "Swift & Fit") are allowed.
 */
export function hasDisallowedMultiClubDelimiter(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return /[/,]|\band\b/i.test(trimmed);
}

