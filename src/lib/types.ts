export type EventType = "regular" | "virtual";

export interface CustomApparelItem {
  id: string;
  label: string;
  options: string[];
}

export function cleanCustomApparelItems(input: unknown): CustomApparelItem[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item, idx) => {
      const row = (item ?? {}) as {
        id?: unknown;
        label?: unknown;
        options?: unknown;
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
      return {
        id,
        label,
        options: rawOptions.length > 0 ? rawOptions : ["Free Size"]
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
  finisher_shirt_enabled?: boolean;
  custom_apparel_items?: CustomApparelItem[];
  gcash_account_name: string;
  gcash_number: string;
  gcash_qr_url: string;
  admin_fee_php: number;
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
  created_at: string;
  updated_at: string;
  category_name?: string;
  distance_label?: string;
  shirt_size_code?: string;
  shirt_size_label?: string;
}

export interface RacePassRecord {
  id: string;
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
  email: string;
  phone: string;
  pricing_tier: PricingTier;
  race_fee_php: number;
  admin_fee_php: number;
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
  created_at: string;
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
  finisher_shirt_enabled?: boolean;
  custom_apparel_items?: CustomApparelItem[];
  early_bird_until: string | null;
  waiver_text: string;
  status: EventStatus;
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
  finisher_shirt_enabled?: boolean;
  custom_apparel_items?: CustomApparelItem[];
  waiver_text: string;
  request_promo_kit: boolean;
  notes: string;
  agreement_accepted: boolean;
  agreement_accepted_at: string;
  categories: UpsertCategoryInput[];
  shirt_sizes: UpsertShirtSizeInput[];
}

