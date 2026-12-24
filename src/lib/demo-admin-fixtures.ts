import type {
  ComplimentaryKitRecord,
  EventWithConfig,
  PhotoLink,
  RegistrationRecord
} from "@/lib/types";

export const DEMO_ADMIN_EVENT_ID = "demo-admin-genx-2027";

export function makeFakeGcashReceiptSvg(opts: {
  refNo: string;
  amountPhp: number;
  senderName: string;
  dateLabel: string;
}): string {
  const safe = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560" viewBox="0 0 420 560">
  <rect width="420" height="560" rx="24" fill="#EFF6FF"/>
  <rect x="0" y="0" width="420" height="96" rx="24" fill="#007DFE"/>
  <rect x="0" y="72" width="420" height="24" fill="#007DFE"/>
  <text x="210" y="48" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="800">GCash Express Send</text>
  <text x="210" y="76" text-anchor="middle" fill="#DBEAFE" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700">SAMPLE RECEIPT — DEMO ONLY</text>

  <rect x="28" y="120" width="364" height="392" rx="18" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="2"/>
  <circle cx="210" cy="176" r="28" fill="#DCFCE7"/>
  <path d="M196 176l10 10 18-20" fill="none" stroke="#16A34A" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="210" y="226" text-anchor="middle" fill="#0F172A" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="700">Sent to GEN-X RUNNING (Demo)</text>
  <text x="210" y="248" text-anchor="middle" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="13">0900 000 0000</text>

  <text x="210" y="302" text-anchor="middle" fill="#0F172A" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="800">&#8369;${opts.amountPhp.toLocaleString("en-PH")}.00</text>
  <line x1="56" y1="330" x2="364" y2="330" stroke="#E2E8F0" stroke-width="1.5"/>

  <text x="56" y="366" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="13">Sender (Fictional)</text>
  <text x="364" y="366" text-anchor="end" fill="#0F172A" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700">${safe(opts.senderName)}</text>

  <text x="56" y="402" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="13">Reference No.</text>
  <text x="364" y="402" text-anchor="end" fill="#0055C4" font-family="ui-monospace, monospace" font-size="14" font-weight="800">${safe(opts.refNo)}</text>

  <text x="56" y="438" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="13">Date &amp; Time</text>
  <text x="364" y="438" text-anchor="end" fill="#0F172A" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600">${safe(opts.dateLabel)}</text>

  <rect x="78" y="464" width="264" height="30" rx="8" fill="#FEF3C7" stroke="#FCD34D"/>
  <text x="210" y="484" text-anchor="middle" fill="#92400E" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="800">FAKE SAMPLE DATA · NO REAL PAYMENT</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export interface DemoAdminInitialData {
  event: EventWithConfig;
  registrations: RegistrationRecord[];
  compKits: ComplimentaryKitRecord[];
  photoLinks: PhotoLink[];
  crewPin: string;
}

export function createDemoAdminFixtures(): DemoAdminInitialData {
  const eventId = DEMO_ADMIN_EVENT_ID;

  const categories = [
    {
      id: "demo-cat-5k",
      event_id: eventId,
      name: "5K Fun Run",
      distance_label: "5K",
      early_bird_fee_php: 450,
      regular_fee_php: 550,
      slot_cap: 150,
      bib_prefix: "5K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal",
      sort_order: 1,
      created_at: "2026-12-01T00:00:00Z"
    },
    {
      id: "demo-cat-10k",
      event_id: eventId,
      name: "10K Challenge",
      distance_label: "10K",
      early_bird_fee_php: 650,
      regular_fee_php: 750,
      slot_cap: 100,
      bib_prefix: "10K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt",
      sort_order: 2,
      created_at: "2026-12-01T00:00:00Z"
    },
    {
      id: "demo-cat-21k",
      event_id: eventId,
      name: "21K Half Marathon",
      distance_label: "21K",
      early_bird_fee_php: 1050,
      regular_fee_php: 1200,
      slot_cap: 50,
      bib_prefix: "21K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt",
      sort_order: 3,
      created_at: "2026-12-01T00:00:00Z"
    }
  ];

  const shirtSizes = [
    { id: "demo-sz-xs", event_id: eventId, size_code: "XS", size_label: "Extra Small", stock_cap: 25, sort_order: 1, created_at: "2026-12-01T00:00:00Z" },
    { id: "demo-sz-s", event_id: eventId, size_code: "S", size_label: "Small", stock_cap: 55, sort_order: 2, created_at: "2026-12-01T00:00:00Z" },
    { id: "demo-sz-m", event_id: eventId, size_code: "M", size_label: "Medium", stock_cap: 90, sort_order: 3, created_at: "2026-12-01T00:00:00Z" },
    { id: "demo-sz-l", event_id: eventId, size_code: "L", size_label: "Large", stock_cap: 75, sort_order: 4, created_at: "2026-12-01T00:00:00Z" },
    { id: "demo-sz-xl", event_id: eventId, size_code: "XL", size_label: "Extra Large", stock_cap: 35, sort_order: 5, created_at: "2026-12-01T00:00:00Z" },
    { id: "demo-sz-2xl", event_id: eventId, size_code: "2XL", size_label: "2X Large", stock_cap: 20, sort_order: 6, created_at: "2026-12-01T00:00:00Z" }
  ];

  const event: EventWithConfig = {
    id: eventId,
    slug: "genx-fun-run-2027-demo-6ja",
    title: "GenX Fun Run 2027",
    subtitle: "Interactive Organizer Dashboard Demo — Sample Data Only",
    description:
      "Sample community fun run event demonstrating live GCash verification, bib assignment, QR race-kit claiming, singlet stock tracking, and complimentary VIP kits.",
    event_date: "2027-02-05T05:00:00+08:00",
    gun_start_note: "Assembly 4:15 AM · 21K 4:45 AM · 10K 5:00 AM · 5K 5:15 AM",
    venue: "Carmona Sports Complex",
    city: "Carmona, Cavite",
    organizer_name: "GEN-X RUNNING",
    organizer_contact: "hello@genxrunning.com",
    poster_url: "/images/event-tagaytay-sunrise.jpg",
    gcash_account_name: "DEMO ONLY — DO NOT PAY",
    gcash_number: "0900 000 0000",
    gcash_qr_url: "",
    admin_fee_php: 30,
    platform_fee_paid_php: 0,
    referral_partner_name: "",
    referral_commission_php: 0,
    early_bird_until: "2027-01-15T23:59:59+08:00",
    shipping_enabled: true,
    shipping_fee_php: 150,
    discount_enabled: true,
    discount_percent: 20,
    bulk_promo_enabled: true,
    bulk_promo_buy_count: 10,
    waiver_text: "Sample demo waiver.",
    refund_policy: "Sample demo event — no real payments or refunds apply.",
    event_type: "regular",
    finisher_shirt_enabled: true,
    finisher_shirt_stock: { XS: 15, S: 30, M: 50, L: 40, XL: 20, "2XL": 10 },
    custom_apparel_items: [],
    status: "published",
    created_by: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    categories,
    shirt_sizes: shirtSizes
  };

  const registrations: RegistrationRecord[] = [
    {
      id: "demo-reg-1",
      event_id: eventId,
      category_id: "demo-cat-5k",
      shirt_size_id: "demo-sz-m",
      finisher_shirt_size: "",
      custom_item_selections: {},
      registration_code: "DEMO-5K101",
      group_id: null,
      bib_number: null,
      full_name: "Alex Navarro (Demo)",
      email: "alex.demo@example.invalid",
      phone: "0900 000 0101",
      gender: "Male",
      birthdate: "1994-03-14",
      club_name: "Sample Runners PH",
      emergency_contact_name: "Pat Navarro (Demo)",
      emergency_contact_phone: "0900 000 0901",
      pricing_tier: "regular",
      race_fee_php: 550,
      admin_fee_php: 30,
      shipping_fee_php: 0,
      claiming_method: "pickup",
      shipping_address: "",
      discount_type: "none",
      discount_id_number: "",
      discount_id_url: "",
      discount_amount_php: 0,
      promo_free_slot: false,
      total_fee_php: 580,
      gcash_ref_no: "900100001122",
      receipt_url: makeFakeGcashReceiptSvg({
        refNo: "900100001122",
        amountPhp: 580,
        senderName: "Alex Navarro",
        dateLabel: "Jan 18, 2027 · 9:14 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: "2027-01-18T01:15:00Z",
      payment_confirmed_at: "2027-01-18T01:15:00Z",
      status: "pending",
      rejection_reason: null,
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: "2027-01-18T01:15:00Z",
      updated_at: "2027-01-18T01:15:00Z",
      category_name: "5K Fun Run",
      distance_label: "5K",
      shirt_size_code: "M",
      shirt_size_label: "Medium"
    },
    {
      id: "demo-reg-2",
      event_id: eventId,
      category_id: "demo-cat-10k",
      shirt_size_id: "demo-sz-l",
      finisher_shirt_size: "L",
      custom_item_selections: {},
      registration_code: "DEMO-10K204",
      group_id: null,
      bib_number: null,
      full_name: "Jamie Villanueva (Demo)",
      email: "jamie.demo@example.invalid",
      phone: "0900 000 0204",
      gender: "Female",
      birthdate: "1991-07-22",
      club_name: "South Pacing Crew (Demo)",
      emergency_contact_name: "Chris Villanueva (Demo)",
      emergency_contact_phone: "0900 000 0902",
      pricing_tier: "regular",
      race_fee_php: 750,
      admin_fee_php: 30,
      shipping_fee_php: 150,
      claiming_method: "shipping",
      shipping_address: "123 Sample St., Brgy. Demo, Biñan, Laguna",
      discount_type: "none",
      discount_id_number: "",
      discount_id_url: "",
      discount_amount_php: 0,
      promo_free_slot: false,
      total_fee_php: 930,
      gcash_ref_no: "900100003344",
      receipt_url: makeFakeGcashReceiptSvg({
        refNo: "900100003344",
        amountPhp: 930,
        senderName: "Jamie Villanueva",
        dateLabel: "Jan 19, 2027 · 2:40 PM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: "2027-01-19T06:41:00Z",
      payment_confirmed_at: "2027-01-19T06:41:00Z",
      status: "pending",
      rejection_reason: null,
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: "2027-01-19T06:41:00Z",
      updated_at: "2027-01-19T06:41:00Z",
      category_name: "10K Challenge",
      distance_label: "10K",
      shirt_size_code: "L",
      shirt_size_label: "Large"
    },
    {
      id: "demo-reg-3",
      event_id: eventId,
      category_id: "demo-cat-21k",
      shirt_size_id: "demo-sz-l",
      finisher_shirt_size: "L",
      custom_item_selections: {},
      registration_code: "DEMO-21K001",
      group_id: null,
      bib_number: "21K-001",
      full_name: "Riley Cruz (Demo)",
      email: "riley.demo@example.invalid",
      phone: "0900 000 0301",
      gender: "Male",
      birthdate: "1989-11-05",
      club_name: "Carmona Striders (Demo)",
      emergency_contact_name: "Robin Cruz (Demo)",
      emergency_contact_phone: "0900 000 0903",
      pricing_tier: "early_bird",
      race_fee_php: 1050,
      admin_fee_php: 30,
      shipping_fee_php: 0,
      claiming_method: "pickup",
      shipping_address: "",
      discount_type: "none",
      discount_id_number: "",
      discount_id_url: "",
      discount_amount_php: 0,
      promo_free_slot: false,
      total_fee_php: 1080,
      gcash_ref_no: "900100005566",
      receipt_url: makeFakeGcashReceiptSvg({
        refNo: "900100005566",
        amountPhp: 1080,
        senderName: "Riley Cruz",
        dateLabel: "Jan 10, 2027 · 8:05 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: "2027-01-10T00:06:00Z",
      payment_confirmed_at: "2027-01-10T00:06:00Z",
      status: "approved",
      rejection_reason: null,
      approved_at: "2027-01-10T02:00:00Z",
      approved_by: "demo-organizer",
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: "2027-01-10T00:06:00Z",
      updated_at: "2027-01-10T02:00:00Z",
      category_name: "21K Half Marathon",
      distance_label: "21K",
      shirt_size_code: "L",
      shirt_size_label: "Large"
    },
    {
      id: "demo-reg-4",
      event_id: eventId,
      category_id: "demo-cat-10k",
      shirt_size_id: "demo-sz-m",
      finisher_shirt_size: "M",
      custom_item_selections: {},
      registration_code: "DEMO-10K001",
      group_id: null,
      bib_number: "10K-001",
      full_name: "Jordan Reyes (Demo)",
      email: "jordan.demo@example.invalid",
      phone: "0900 000 0302",
      gender: "Prefer not to say",
      birthdate: "1996-02-19",
      club_name: "Sample Runners PH",
      emergency_contact_name: "Lee Reyes (Demo)",
      emergency_contact_phone: "0900 000 0904",
      pricing_tier: "early_bird",
      race_fee_php: 650,
      admin_fee_php: 30,
      shipping_fee_php: 0,
      claiming_method: "pickup",
      shipping_address: "",
      discount_type: "none",
      discount_id_number: "",
      discount_id_url: "",
      discount_amount_php: 0,
      promo_free_slot: false,
      total_fee_php: 680,
      gcash_ref_no: "900100007788",
      receipt_url: makeFakeGcashReceiptSvg({
        refNo: "900100007788",
        amountPhp: 680,
        senderName: "Jordan Reyes",
        dateLabel: "Jan 11, 2027 · 6:22 PM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: "2027-01-11T10:23:00Z",
      payment_confirmed_at: "2027-01-11T10:23:00Z",
      status: "approved",
      rejection_reason: null,
      approved_at: "2027-01-11T12:00:00Z",
      approved_by: "demo-organizer",
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: "2027-01-11T10:23:00Z",
      updated_at: "2027-01-11T12:00:00Z",
      category_name: "10K Challenge",
      distance_label: "10K",
      shirt_size_code: "M",
      shirt_size_label: "Medium"
    },
    {
      id: "demo-reg-5",
      event_id: eventId,
      category_id: "demo-cat-5k",
      shirt_size_id: "demo-sz-s",
      finisher_shirt_size: "",
      custom_item_selections: {},
      registration_code: "DEMO-5K001",
      group_id: null,
      bib_number: "5K-001",
      full_name: "Casey Santos (Demo)",
      email: "casey.demo@example.invalid",
      phone: "0900 000 0303",
      gender: "Female",
      birthdate: "1999-09-09",
      club_name: "",
      emergency_contact_name: "Dana Santos (Demo)",
      emergency_contact_phone: "0900 000 0905",
      pricing_tier: "early_bird",
      race_fee_php: 450,
      admin_fee_php: 30,
      shipping_fee_php: 0,
      claiming_method: "pickup",
      shipping_address: "",
      discount_type: "none",
      discount_id_number: "",
      discount_id_url: "",
      discount_amount_php: 0,
      promo_free_slot: false,
      total_fee_php: 480,
      gcash_ref_no: "900100009900",
      receipt_url: makeFakeGcashReceiptSvg({
        refNo: "900100009900",
        amountPhp: 480,
        senderName: "Casey Santos",
        dateLabel: "Jan 12, 2027 · 11:10 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: "2027-01-12T03:11:00Z",
      payment_confirmed_at: "2027-01-12T03:11:00Z",
      status: "approved",
      rejection_reason: null,
      approved_at: "2027-01-12T04:00:00Z",
      approved_by: "demo-organizer",
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: "2027-01-12T03:11:00Z",
      updated_at: "2027-01-12T04:00:00Z",
      category_name: "5K Fun Run",
      distance_label: "5K",
      shirt_size_code: "S",
      shirt_size_label: "Small"
    },
    {
      id: "demo-reg-6",
      event_id: eventId,
      category_id: "demo-cat-5k",
      shirt_size_id: "demo-sz-xl",
      finisher_shirt_size: "",
      custom_item_selections: {},
      registration_code: "DEMO-5K002",
      group_id: null,
      bib_number: "5K-002",
      full_name: "Morgan Tan (Demo)",
      email: "morgan.demo@example.invalid",
      phone: "0900 000 0304",
      gender: "Male",
      birthdate: "1986-04-30",
      club_name: "Carmona Striders (Demo)",
      emergency_contact_name: "Avery Tan (Demo)",
      emergency_contact_phone: "0900 000 0906",
      pricing_tier: "early_bird",
      race_fee_php: 450,
      admin_fee_php: 30,
      shipping_fee_php: 0,
      claiming_method: "pickup",
      shipping_address: "",
      discount_type: "none",
      discount_id_number: "",
      discount_id_url: "",
      discount_amount_php: 0,
      promo_free_slot: false,
      total_fee_php: 480,
      gcash_ref_no: "900100001234",
      receipt_url: makeFakeGcashReceiptSvg({
        refNo: "900100001234",
        amountPhp: 480,
        senderName: "Morgan Tan",
        dateLabel: "Jan 09, 2027 · 4:50 PM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: "2027-01-09T08:50:00Z",
      payment_confirmed_at: "2027-01-09T08:50:00Z",
      status: "approved",
      rejection_reason: null,
      approved_at: "2027-01-09T10:00:00Z",
      approved_by: "demo-organizer",
      kit_claimed: true,
      kit_claimed_at: "2027-02-03T06:30:00Z",
      kit_claimed_by: "demo-crew",
      created_at: "2027-01-09T08:50:00Z",
      updated_at: "2027-02-03T06:30:00Z",
      category_name: "5K Fun Run",
      distance_label: "5K",
      shirt_size_code: "XL",
      shirt_size_label: "Extra Large"
    }
  ];

  const compKits: ComplimentaryKitRecord[] = [
    {
      id: "demo-comp-1",
      event_id: eventId,
      recipient_name: "Taylor Lim (Sponsor VIP)",
      category_name: "10K Challenge",
      singlet_size: "M",
      finisher_shirt_size: "M",
      extra_items: "VIP Lanyard",
      bib_number: "VIP-001",
      reason: "Sponsor / VIP",
      notes: "Sample complimentary entry — excluded from ₱30 billing",
      claimed: false,
      claimed_at: null,
      created_at: "2027-01-15T00:00:00Z"
    }
  ];

  const photoLinks: PhotoLink[] = [
    {
      label: "Finish Line Album (Sample)",
      url: "https://genxrunning.com/photos/",
      logo_url: ""
    }
  ];

  return {
    event,
    registrations,
    compKits,
    photoLinks,
    crewPin: "4829"
  };
}
