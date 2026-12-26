import type {
  EventBillingRow,
  EventRecord,
  EventWithConfig,
  PricingTier,
  RaceCategory,
  RegistrationRecord
} from "./types";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function formatPhp(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₱${safe.toLocaleString("en-PH")}`;
}

const PAID_UPGRADE_FULFILLMENT_STATUSES = new Set([
  "preorder_paid",
  "in_production",
  "packed",
  "shipped",
  "delivered"
]);

/**
 * Returns false ONLY for Free Digital (₱0) virtual run entries that have not
 * confirmed a paid physical upgrade yet (fulfillment_status in
 * none | awaiting_upgrade_payment). All regular events and paid registrations
 * remain billable as usual.
 */
export function isBillableRegistration(reg: {
  reward_tier?: string | null;
  gcash_ref_no?: string | null;
  total_fee_php?: number | null;
  fulfillment_status?: string | null;
}): boolean {
  const isFreeDigital =
    reg.reward_tier === "digital_free" &&
    String(reg.gcash_ref_no || "").toUpperCase() === "FREE-DIGITAL" &&
    (reg.total_fee_php ?? 0) === 0;
  if (isFreeDigital) return false;

  // Virtual upgrade awaiting organizer verification of GCash receipt
  if (reg.fulfillment_status === "awaiting_upgrade_payment") return false;

  // If marked as an upgrade tier, require confirmed paid fulfillment status
  if (
    (reg.reward_tier === "medal_only" || reg.reward_tier === "medal_shirt") &&
    reg.fulfillment_status &&
    !PAID_UPGRADE_FULFILLMENT_STATUSES.has(reg.fulfillment_status)
  ) {
    return false;
  }

  return true;
}

export function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

export function formatEventDateRange(event: {
  event_type?: string;
  event_date: string;
  challenge_start_date?: string | null;
  challenge_end_date?: string | null;
}): string {
  if (
    event.event_type === "virtual" &&
    event.challenge_start_date &&
    event.challenge_end_date
  ) {
    const start = new Date(event.challenge_start_date);
    const end = new Date(event.challenge_end_date);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      const startYear = new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        year: "numeric"
      }).format(start);
      const endYear = new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        year: "numeric"
      }).format(end);
      const startLabel = new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        ...(startYear !== endYear ? { year: "numeric" } : {})
      }).format(start);
      const endLabel = new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        year: "numeric"
      }).format(end);
      return `${startLabel} – ${endLabel}`;
    }
  }
  return formatEventDate(event.event_date);
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) {
    return "N/A";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function generateRegistrationCode(): string {
  let code = "GENX-";
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
    code += CODE_ALPHABET[idx];
  }
  return code;
}

export function isEarlyBirdActive(earlyBirdUntil?: string | null): boolean {
  if (!earlyBirdUntil) {
    return false;
  }
  const cutoff = new Date(earlyBirdUntil);
  if (Number.isNaN(cutoff.getTime())) {
    return false;
  }
  return Date.now() <= cutoff.getTime();
}

export function getActiveCategoryPrice(
  category: RaceCategory,
  earlyBirdUntil?: string | null
): { feePhp: number; tier: PricingTier } {
  if (isEarlyBirdActive(earlyBirdUntil)) {
    return {
      feePhp: category.early_bird_fee_php,
      tier: "early_bird"
    };
  }
  return {
    feePhp: category.regular_fee_php,
    tier: "regular"
  };
}

export function suggestNextBibNumber(
  category: RaceCategory | undefined,
  existingRegistrations: RegistrationRecord[]
): string {
  const prefix = (category?.bib_prefix || category?.distance_label || "RUN")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  let maxNumber = 0;
  const matchPrefix = `${prefix}-`;
  for (const reg of existingRegistrations) {
    if (!reg.bib_number) continue;
    const normalized = reg.bib_number.toUpperCase();
    if (normalized.startsWith(matchPrefix)) {
      const numericPart = Number.parseInt(normalized.slice(matchPrefix.length), 10);
      if (!Number.isNaN(numericPart) && numericPart > maxNumber) {
        maxNumber = numericPart;
      }
    }
  }
  const next = String(maxNumber + 1).padStart(4, "0");
  return `${prefix}-${next}`;
}

function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildRegistrationsCsv(
  event: EventRecord,
  registrations: RegistrationRecord[]
): string {
  const headers = [
    "Event",
    "Registration Code",
    "Group ID",
    "Bib Number",
    "Status",
    "Kit Claimed",
    "Kit Claimed At",
    "Claiming Method",
    "Shipping Address",
    "Shipping Fee (PHP)",
    "Full Name",
    "Email",
    "Mobile Phone",
    "Gender",
    "Birthdate",
    "Club / Team",
    "Category",
    "Distance",
    "Singlet Size",
    "Pricing Tier",
    "Discount Type",
    "Discount ID #",
    "Discount Amount (PHP)",
    "Promo Free Slot",
    "Race Fee (PHP)",
    "Web Admin Fee (PHP)",
    "Total Paid (PHP)",
    "GCash Ref No",
    "Waiver Accepted",
    "Finisher Shirt",
    "Extra Items",
    "Waiver Timestamp",
    "Payment Confirmed At",
    "Emergency Contact",
    "Emergency Phone",
    "Rejection Reason",
    "Registered At",
    "Approved At"
  ];

  const rows = registrations.map((r) =>
    [
      event.title,
      r.registration_code,
      r.group_id ?? "",
      r.bib_number ?? "",
      r.status,
      r.kit_claimed ? "Yes" : "No",
      r.kit_claimed_at ?? "",
      r.claiming_method ?? "pickup",
      r.shipping_address ?? "",
      r.shipping_fee_php ?? 0,
      r.full_name,
      r.email,
      r.phone,
      r.gender,
      r.birthdate,
      r.club_name,
      r.category_name ?? "",
      r.distance_label ?? "",
      r.shirt_size_code ?? "",
      r.pricing_tier,
      r.discount_type ?? "none",
      r.discount_id_number ?? "",
      r.discount_amount_php ?? 0,
      r.promo_free_slot ? "Yes" : "No",
      r.race_fee_php,
      r.admin_fee_php,
      r.total_fee_php,
      r.gcash_ref_no,
      r.waiver_accepted ? "Yes" : "No",
      r.finisher_shirt_size ?? "",
      r.custom_item_selections
        ? Object.entries(r.custom_item_selections)
            .filter(([, v]) => Boolean(v))
            .map(([k, v]) => `${k}: ${v}`)
            .join(" | ")
        : "",
      r.waiver_accepted_at,
      r.payment_confirmed_at ?? "",
      r.emergency_contact_name,
      r.emergency_contact_phone,
      r.rejection_reason ?? "",
      r.created_at,
      r.approved_at ?? ""
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return `\uFEFF${[headers.map(escapeCsvCell).join(","), ...rows].join("\r\n")}`;
}

export function buildEventEarningsCsv(
  entries: Array<{ event: EventWithConfig; billing: EventBillingRow }>
): string {
  const headers = [
    "Event Title",
    "Slug",
    "Status",
    "Event Date",
    "Organizer",
    "Approved Runners",
    "Pending Runners",
    "Rejected Runners",
    "Kits Claimed",
    "Web Admin Fee / Runner (PHP)",
    "Gross Admin Fee Earnings (PHP)",
    "Referral Partner",
    "Partner Commission / Runner (PHP)",
    "Partner Commission Due (PHP)",
    "Net GenX Earnings (PHP)",
    "Settled / Paid (PHP)",
    "Balance Due (PHP)",
    "Gross Runner Payments Collected (PHP)"
  ];

  let sumApproved = 0;
  let sumPending = 0;
  let sumRejected = 0;
  let sumClaimed = 0;
  let sumGrossAdmin = 0;
  let sumPartnerDue = 0;
  let sumNetGenx = 0;
  let sumPaid = 0;
  let sumBalance = 0;
  let sumGrossRunner = 0;

  const rows = entries.map(({ event, billing }) => {
    const commissionRate = event.referral_commission_php ?? 0;
    const partnerDue = billing.approved_count * commissionRate;
    const netGenx = Math.max(0, billing.total_fee_due_php - partnerDue);

    sumApproved += billing.approved_count;
    sumPending += billing.pending_count;
    sumRejected += billing.rejected_count;
    sumClaimed += billing.claimed_count;
    sumGrossAdmin += billing.total_fee_due_php;
    sumPartnerDue += partnerDue;
    sumNetGenx += netGenx;
    sumPaid += billing.platform_fee_paid_php;
    sumBalance += billing.balance_due_php;
    sumGrossRunner += billing.gross_runner_payments_php;

    return [
      event.title,
      event.slug,
      event.status,
      formatEventDate(event.event_date),
      event.organizer_name,
      billing.approved_count,
      billing.pending_count,
      billing.rejected_count,
      billing.claimed_count,
      billing.admin_fee_php,
      billing.total_fee_due_php,
      event.referral_partner_name ?? "",
      commissionRate,
      partnerDue,
      netGenx,
      billing.platform_fee_paid_php,
      billing.balance_due_php,
      billing.gross_runner_payments_php
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const totalRow = [
    "TOTAL",
    "",
    "",
    "",
    "",
    sumApproved,
    sumPending,
    sumRejected,
    sumClaimed,
    "",
    sumGrossAdmin,
    "",
    "",
    sumPartnerDue,
    sumNetGenx,
    sumPaid,
    sumBalance,
    sumGrossRunner
  ]
    .map(escapeCsvCell)
    .join(",");

  return `\uFEFF${[
    headers.map(escapeCsvCell).join(","),
    ...rows,
    totalRow
  ].join("\r\n")}`;
}

export function buildOrganizerInvoiceText(
  event: EventRecord,
  billing: EventBillingRow
): string {
  return [
    `GEN-X RUNNING | GenX-Racereg Billing Summary`,
    `Event: ${event.title}`,
    `Organizer: ${event.organizer_name}`,
    `Event Date: ${formatEventDate(event.event_date)}`,
    ``,
    `Approved Runners: ${billing.approved_count}`,
    `Web Admin Fee Rate: ${formatPhp(billing.admin_fee_php)} per approved runner`,
    `Total Web Admin Fee Due: ${formatPhp(billing.total_fee_due_php)}`,
    `Amount Settled: ${formatPhp(billing.platform_fee_paid_php)}`,
    `Remaining Balance Due: ${formatPhp(billing.balance_due_php)}`,
    ``,
    `Pending Review: ${billing.pending_count} | Kits Claimed: ${billing.claimed_count}`,
    `Thank you for partnering with GEN-X RUNNING (https://www.facebook.com/GenXRunning/).`
  ].join("\n");
}

export function extractRegistrationCodeFromQr(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const directMatch = trimmed.toUpperCase().match(/GENX-[A-Z0-9]{4,10}/);
  if (directMatch) {
    return directMatch[0];
  }

  try {
    const parsed = new URL(trimmed);
    const segments = parsed.pathname.split("/").filter(Boolean);
    const passIdx = segments.indexOf("pass");
    if (passIdx !== -1 && segments[passIdx + 1]) {
      return segments[passIdx + 1].toUpperCase();
    }
    const queryCode = parsed.searchParams.get("code");
    if (queryCode) {
      return queryCode.trim().toUpperCase();
    }
  } catch {
    // Plain text input fallback
  }

  return trimmed.toUpperCase();
}

export function toDateTimeLocalInputValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocalInputValue(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}
