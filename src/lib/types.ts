export type EventType = "regular" | "virtual";
export type VirtualMode = "single" | "cumulative" | "both";
export type RewardTier = "standard" | "digital_free" | "medal_only" | "medal_shirt";
export type FulfillmentStatus =
  | "none"
  | "awaiting_upgrade_payment"
  | "preorder_paid"
  | "in_production"
  | "packed"
  | "shipped"
  | "delivered";
export type ShippingRatesMap = Record<string, number>;

export interface VirtualRunLogRecord {
  id: string;
  event_id: string;
  registration_id: string;
  run_date: string;
  distance_km: number;
  elapsed_seconds: number;
  source_app: string;
  activity_url: string;
  is_treadmill: boolean;
  proof_path: string;
  pace_seconds_per_km: number;
  flag_fast_pace: boolean;
  flag_duplicate: boolean;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  reviewed_by?: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at?: string;
  // Optional joined fields for admin queue
  runner_name?: string;
  registration_code?: string;
  category_name?: string;
  target_km?: number;
}

export type LeaderboardVisibility =
  | "first_last_initial"
  | "nickname"
  | "full_name"
  | "anonymous";

export interface VirtualLeaderboardRow {
  rank: number;
  bib_number?: string | null;
  display_name: string;
  club_name?: string | null;
  gender?: string | null;
  category_name: string;
  distance_label: string;
  target_km: number;
  verified_km: number;
  progress_pct: number;
  finisher_verified: boolean;
  active_days?: number | null;
  reached_km_at?: string | null;
}

export interface VirtualRunnerPublicRun {
  run_date: string;
  distance_km: number;
}

export interface VirtualRunnerPublicDetail {
  bib_number: string;
  display_name: string;
  club_name: string | null;
  category_name: string;
  distance_label: string;
  target_km: number;
  verified_km: number;
  progress_pct: number;
  finisher_verified: boolean;
  approved_run_count: number;
  current_streak: number;
  recent_runs: VirtualRunnerPublicRun[];
}

export interface CustomApparelItem {
  id: string;
  label: string;
  options: string[];
  stock_caps?: Record<string, number>;
}

export interface ExtraApparelAvailability {
  finisher_shirt: Record<string, number>;
  custom_items: Record<string, Record<string, number>>;
}

export function cleanStockMap(input: unknown): Record<string, number> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    const key = k.trim();
    const num = Math.max(0, Math.floor(Number(v) || 0));
    if (key && num > 0) {
      out[key] = num;
    }
  }
  return out;
}

export function distributeStockCaps<T extends { stock_cap: number }>(
  sizes: T[],
  targetTotal: number
): T[] {
  const target = Math.max(0, Math.floor(Number(targetTotal) || 0));
  if (sizes.length === 0) return sizes;
  const currentTotal = sizes.reduce(
    (sum, s) => sum + Math.max(0, Number(s.stock_cap) || 0),
    0
  );
  const weights =
    currentTotal > 0
      ? sizes.map((s) => Math.max(0, Number(s.stock_cap) || 0) / currentTotal)
      : sizes.map(() => 1 / sizes.length);
  const exact = weights.map((w) => w * target);
  const floored = exact.map((val) => Math.floor(val));
  let remainder = target - floored.reduce((sum, n) => sum + n, 0);
  const order = exact
    .map((val, idx) => ({ idx, frac: val - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }
  return sizes.map((s, idx) => ({ ...s, stock_cap: floored[idx] }));
}

export function parseStockCapsText(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const chunk of text.split(",")) {
    const [rawKey, rawVal] = chunk.split(":");
    const key = (rawKey ?? "").trim();
    const val = Math.max(0, Math.floor(Number((rawVal ?? "").trim()) || 0));
    if (key && val > 0) {
      out[key] = val;
    }
  }
  return out;
}

export function formatStockCapsText(caps?: Record<string, number>): string {
  if (!caps) return "";
  return Object.entries(caps)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");
}

export function cleanCustomApparelItems(input: unknown): CustomApparelItem[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item, idx) => {
      const row = (item ?? {}) as {
        id?: unknown;
        label?: unknown;
        options?: unknown;
        stock_caps?: unknown;
      };
      const label = String(row.label ?? "").trim();
      const rawOptions = Array.isArray(row.options)
        ? row.options.map((o) => String(o ?? "").trim()).filter(Boolean)
        : String(row.options ?? "")
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean);
      const id =
        String(row.id ?? "").trim() ||
        label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
        `item-${idx + 1}`;
      const stock_caps = cleanStockMap(row.stock_caps);
      return {
        id,
        label,
        options: rawOptions.length > 0 ? rawOptions : ["Free Size"],
        ...(Object.keys(stock_caps).length > 0 ? { stock_caps } : {})
      };
    })
    .filter((item) => item.label.length > 0);
}

export interface ComplimentaryKitRecord {
  id: string;
  event_id: string;
  recipient_name: string;
  category_name: string;
  singlet_size: string;
  finisher_shirt_size: string;
  extra_items: string;
  bib_number: string;
  reason: string;
  notes: string;
  claimed: boolean;
  claimed_at: string | null;
  created_at: string;
}

export type EventStatus = "draft" | "published" | "closed" | "archived";
export type RegistrationStatus = "pending" | "approved" | "rejected";
export type PricingTier = "early_bird" | "regular";
export type RunnerGender = "Male" | "Female" | "Prefer not to say";
export type UserRole = "super_admin" | "organizer";

export type DiscountType = "none" | "senior" | "pwd" | "student";
export type ClaimingMethod = "pickup" | "shipping";

export interface EntitlementImage {
  label: string;
  image_url: string;
}

export interface PhotoLink {
  label: string;
  url: string;
  logo_url?: string;
}

export function cleanPhotoLinks(input: unknown): PhotoLink[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => {
      const row = (item ?? {}) as Partial<PhotoLink>;
      return {
        label: String(row.label ?? "").trim(),
        url: String(row.url ?? "").trim(),
        logo_url: String(row.logo_url ?? "").trim()
      };
    })
    .filter((row) => /^https?:\/\//i.test(row.url));
}

export interface EventRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  event_date: string;
  gun_start_note: string;
  venue: string;
  city: string;
  organizer_name: string;
  organizer_contact: string;
  poster_url: string;
  entitlement_images?: EntitlementImage[];
  photo_links?: PhotoLink[];
  has_results?: boolean;
  event_type?: EventType;
  singlet_enabled?: boolean;
  finisher_shirt_enabled?: boolean;
  finisher_shirt_stock?: Record<string, number>;
  virtual_mode?: VirtualMode;
  challenge_start_date?: string | null;
  challenge_end_date?: string | null;
  submission_grace_days?: number;
  allow_free_digital_tier?: boolean;
  upgrade_preorder_open_at?: string | null;
  upgrade_preorder_close_at?: string | null;
  engraving_cutoff_at?: string | null;
  shipping_rates_json?: ShippingRatesMap;
  no_completion_no_reward?: boolean;
  medal_only_price_php?: number;
  medal_shirt_price_php?: number;
  certificate_template_url?: string | null;
  certificate_layout?: CertificateLayout | null;
  ebib_template_url?: string | null;
  ebib_layout?: EbibLayout | null;
  custom_apparel_items?: CustomApparelItem[];
  gcash_account_name: string;
  gcash_number: string;
  gcash_qr_url: string;
  admin_fee_php: number;
  organizer_absorbs_admin_fee?: boolean;
  referral_partner_name?: string;
  referral_commission_php?: number;
  shipping_enabled?: boolean;
  shipping_fee_php?: number;
  discount_enabled?: boolean;
  discount_percent?: number;
  bulk_promo_enabled?: boolean;
  bulk_promo_buy_count?: number;
  refund_policy?: string;
  early_bird_until: string | null;
  waiver_text: string;
  status: EventStatus;
  is_featured?: boolean;
  featured_order?: number | null;
  platform_fee_paid_php: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RaceCategory {
  id: string;
  event_id: string;
  name: string;
  distance_label: string;
  early_bird_fee_php: number;
  regular_fee_php: number;
  slot_cap: number;
  bib_prefix: string;
  inclusions: string;
  sort_order: number;
  created_at: string;
}

export interface ShirtSize {
  id: string;
  event_id: string;
  size_code: string;
  size_label: string;
  stock_cap: number;
  sort_order: number;
  created_at: string;
}

export interface EventWithConfig extends EventRecord {
  categories: RaceCategory[];
  shirt_sizes: ShirtSize[];
}

export interface CategoryAvailability {
  id: string;
  used_slots: number;
  remaining_slots: number;
}

export interface ShirtSizeAvailability {
  id: string;
  used_stock: number;
  remaining_stock: number;
}

export interface EventAvailability {
  categories: CategoryAvailability[];
  shirt_sizes: ShirtSizeAvailability[];
}

export interface RegistrationRecord {
  id: string;
  event_id: string;
  category_id: string;
  shirt_size_id: string;
  registration_code: string;
  group_id?: string | null;
  bib_number: string | null;
  full_name: string;
  display_nickname?: string | null;
  leaderboard_visibility?: LeaderboardVisibility;
  email: string;
  phone: string;
  gender: RunnerGender;
  birthdate: string;
  club_name: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  pricing_tier: PricingTier;
  race_fee_php: number;
  admin_fee_php: number;
  shipping_fee_php?: number;
  claiming_method?: ClaimingMethod;
  shipping_address?: string;
  discount_type?: DiscountType;
  discount_id_number?: string;
  discount_id_url?: string;
  discount_amount_php?: number;
  promo_free_slot?: boolean;
  total_fee_php: number;
  gcash_ref_no: string;
  receipt_url: string;
  waiver_accepted: boolean;
  waiver_accepted_at: string;
  payment_confirmed_at?: string | null;
  finisher_shirt_size?: string;
  custom_item_selections?: Record<string, string>;
  status: RegistrationStatus;
  rejection_reason: string | null;
  approved_at: string | null;
  approved_by: string | null;
  kit_claimed: boolean;
  kit_claimed_at: string | null;
  kit_claimed_by: string | null;
  medal_interest_waitlist?: boolean;
  reward_tier?: RewardTier;
  verified_km?: number;
  virtual_finisher_verified?: boolean;
  virtual_finisher_verified_at?: string | null;
  shipping_region?: string;
  engraving_name?: string;
  fulfillment_status?: FulfillmentStatus;
  courier?: string;
  tracking_number?: string;
  shipped_at?: string | null;
  created_at: string;
  updated_at: string;
  category_name?: string;
  distance_label?: string;
  shirt_size_code?: string;
  shirt_size_label?: string;
}

export interface RacePassRecord {
  id: string;
  is_masked?: boolean;
  registration_code: string;
  group_id?: string | null;
  event_slug: string;
  event_title: string;
  event_date: string;
  gun_start_note: string;
  venue: string;
  city: string;
  organizer_name: string;
  organizer_contact: string;
  category_name: string;
  distance_label: string;
  shirt_size_code: string;
  shirt_size_label: string;
  bib_number: string | null;
  full_name: string;
  display_nickname?: string | null;
  leaderboard_visibility?: LeaderboardVisibility;
  club_name?: string | null;
  email: string;
  phone: string;
  pricing_tier: PricingTier;
  race_fee_php: number;
  admin_fee_php: number;
  organizer_absorbs_admin_fee?: boolean;
  shipping_fee_php?: number;
  claiming_method?: ClaimingMethod;
  shipping_address?: string;
  discount_type?: DiscountType;
  discount_id_number?: string;
  discount_amount_php?: number;
  promo_free_slot?: boolean;
  total_fee_php: number;
  gcash_ref_no: string;
  waiver_accepted_at: string;
  status: RegistrationStatus;
  rejection_reason: string | null;
  kit_claimed: boolean;
  kit_claimed_at: string | null;
  event_type?: EventType;
  finisher_shirt_size?: string;
  shipping_region?: string;
  medal_interest_waitlist?: boolean;
  reward_tier?: RewardTier;
  verified_km?: number;
  virtual_finisher_verified?: boolean;
  virtual_finisher_verified_at?: string | null;
  engraving_name?: string;
  fulfillment_status?: FulfillmentStatus;
  courier?: string;
  tracking_number?: string;
  shipped_at?: string | null;
  virtual_mode?: VirtualMode;
  challenge_start_date?: string | null;
  challenge_end_date?: string | null;
  submission_grace_days?: number;
  allow_free_digital_tier?: boolean;
  upgrade_preorder_open_at?: string | null;
  upgrade_preorder_close_at?: string | null;
  engraving_cutoff_at?: string | null;
  shipping_rates_json?: ShippingRatesMap;
  no_completion_no_reward?: boolean;
  medal_only_price_php?: number;
  medal_shirt_price_php?: number;
  gcash_qr_url?: string;
  gcash_account_name?: string;
  gcash_number?: string;
  certificate_template_url?: string | null;
  certificate_layout?: CertificateLayout | null;
  ebib_template_url?: string | null;
  ebib_layout?: EbibLayout | null;
  created_at: string;
}

export type EbibTextFieldKey =
  | "bib_number"
  | "runner_name"
  | "category_label"
  | "event_title"
  | "reg_code";

export interface EbibLayout {
  bib_number: CertificateFieldConfig;
  runner_name: CertificateFieldConfig;
  category_label: CertificateFieldConfig;
  event_title: CertificateFieldConfig;
  reg_code: CertificateFieldConfig;
  qr_code: CertificateQrConfig;
}

export type CertificateTextFieldKey =
  | "runner_name"
  | "category_distance"
  | "elapsed_time"
  | "avg_pace"
  | "completion_date"
  | "bib_code";

export interface CertificateFieldConfig {
  enabled: boolean;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  align: "left" | "center" | "right";
  weight: "normal" | "bold";
  maxWidthPct?: number;
}

export interface CertificateQrConfig {
  enabled: boolean;
  x: number;
  y: number;
  sizePct: number;
}

export interface CertificatePhotoConfig {
  enabled: boolean;
  x: number;
  y: number;
  sizePct: number;
  shape: "circle" | "rounded" | "square";
  borderColor: string;
  borderWidth: number;
}

export interface CertificateLayout {
  runner_name: CertificateFieldConfig;
  category_distance: CertificateFieldConfig;
  elapsed_time: CertificateFieldConfig;
  avg_pace: CertificateFieldConfig;
  completion_date: CertificateFieldConfig;
  bib_code: CertificateFieldConfig;
  qr_code: CertificateQrConfig;
  runner_photo?: CertificatePhotoConfig;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  assigned_event_ids: string[];
  must_change_password?: boolean;
}

export interface OrganizerAccount {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  event_ids: string[];
  created_at: string;
}

export interface EventBillingRow {
  event_id: string;
  pending_count: number;
  approved_count: number;
  rejected_count: number;
  claimed_count: number;
  admin_fee_php: number;
  total_fee_due_php: number;
  platform_fee_paid_php: number;
  balance_due_php: number;
  gross_runner_payments_php: number;
}

export interface CreateRegistrationPayload {
  event_id: string;
  category_id: string;
  shirt_size_id: string;
  full_name: string;
  email: string;
  phone: string;
  gender: RunnerGender;
  birthdate: string;
  club_name: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  gcash_ref_no: string;
  receipt_url: string;
  waiver_accepted: boolean;
  waiver_accepted_at: string;
}

export interface GroupRunnerInput {
  category_id: string;
  shirt_size_id: string;
  full_name: string;
  email: string;
  phone: string;
  gender: RunnerGender;
  birthdate: string;
  club_name: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  discount_type: DiscountType;
  discount_id_number: string;
  discount_id_url: string;
  finisher_shirt_size?: string;
  custom_item_selections?: Record<string, string>;
}

export interface CreateGroupRegistrationPayload {
  event_id: string;
  runners: GroupRunnerInput[];
  claiming_method: ClaimingMethod;
  shipping_address: string;
  gcash_ref_no: string;
  receipt_url: string;
  waiver_accepted: boolean;
  waiver_accepted_at: string;
  payment_confirmed_at?: string;
}

export interface UpsertCategoryInput {
  id?: string;
  name: string;
  distance_label: string;
  early_bird_fee_php: number;
  regular_fee_php: number;
  slot_cap: number;
  bib_prefix: string;
  inclusions: string;
  sort_order: number;
}

export interface UpsertShirtSizeInput {
  id?: string;
  size_code: string;
  size_label: string;
  stock_cap: number;
  sort_order: number;
}

export interface UpsertEventPayload {
  id?: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  event_date: string;
  gun_start_note: string;
  venue: string;
  city: string;
  organizer_name: string;
  organizer_contact: string;
  poster_url: string;
  entitlement_images?: EntitlementImage[];
  photo_links?: PhotoLink[];
  gcash_account_name: string;
  gcash_number: string;
  gcash_qr_url: string;
  admin_fee_php: number;
  organizer_absorbs_admin_fee?: boolean;
  referral_partner_name?: string;
  referral_commission_php?: number;
  shipping_enabled?: boolean;
  shipping_fee_php?: number;
  discount_enabled?: boolean;
  discount_percent?: number;
  bulk_promo_enabled?: boolean;
  bulk_promo_buy_count?: number;
  refund_policy?: string;
  event_type?: EventType;
  singlet_enabled?: boolean;
  finisher_shirt_enabled?: boolean;
  finisher_shirt_stock?: Record<string, number>;
  virtual_mode?: VirtualMode;
  challenge_start_date?: string | null;
  challenge_end_date?: string | null;
  submission_grace_days?: number;
  allow_free_digital_tier?: boolean;
  upgrade_preorder_open_at?: string | null;
  upgrade_preorder_close_at?: string | null;
  engraving_cutoff_at?: string | null;
  shipping_rates_json?: ShippingRatesMap;
  no_completion_no_reward?: boolean;
  medal_only_price_php?: number;
  medal_shirt_price_php?: number;
  custom_apparel_items?: CustomApparelItem[];
  early_bird_until: string | null;
  waiver_text: string;
  status: EventStatus;
  is_featured?: boolean;
  featured_order?: number | null;
  categories: UpsertCategoryInput[];
  shirt_sizes: UpsertShirtSizeInput[];
}

export type OnboardingStatus = "pending" | "reviewed" | "published";

export interface OnboardingSubmissionRecord {
  id: string;
  event_id: string | null;
  organizer_name: string;
  organizer_email: string;
  organizer_contact: string;
  organizer_messenger_url: string;
  organizer_id_url: string;
  event_title: string;
  event_date: string | null;
  venue: string;
  city: string;
  request_promo_kit: boolean;
  notes: string;
  poster_url: string;
  gcash_qr_url: string;
  entitlement_images: EntitlementImage[];
  organizer_absorbs_admin_fee?: boolean;
  agreement_accepted: boolean;
  agreement_accepted_at: string | null;
  status: OnboardingStatus;
  created_at: string;
}

export interface CreateOnboardingPayload {
  organizer_name: string;
  organizer_email: string;
  organizer_contact: string;
  organizer_messenger_url: string;
  organizer_id_url: string;
  event_title: string;
  subtitle: string;
  description: string;
  event_date: string;
  gun_start_note: string;
  venue: string;
  city: string;
  poster_url: string;
  entitlement_images: EntitlementImage[];
  gcash_account_name: string;
  gcash_number: string;
  gcash_qr_url: string;
  early_bird_until: string | null;
  shipping_enabled: boolean;
  shipping_fee_php: number;
  discount_enabled: boolean;
  discount_percent: number;
  bulk_promo_enabled: boolean;
  bulk_promo_buy_count: number;
  refund_policy?: string;
  event_type?: EventType;
  virtual_mode?: VirtualMode;
  challenge_start_date?: string | null;
  singlet_enabled?: boolean;
  finisher_shirt_enabled?: boolean;
  finisher_shirt_stock?: Record<string, number>;
  custom_apparel_items?: CustomApparelItem[];
  organizer_absorbs_admin_fee?: boolean;
  waiver_text: string;
  request_promo_kit: boolean;
  notes: string;
  agreement_accepted: boolean;
  agreement_accepted_at: string;
  categories: UpsertCategoryInput[];
  shirt_sizes: UpsertShirtSizeInput[];
}

