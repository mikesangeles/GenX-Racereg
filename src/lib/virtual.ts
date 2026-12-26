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
