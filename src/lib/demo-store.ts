import { cleanCustomApparelItems, cleanPhotoLinks, cleanStockMap } from "./types";
import {
  generateRegistrationCode,
  getActiveCategoryPrice,
  isEarlyBirdActive,
  slugify
} from "./format";
import type {
  CreateGroupRegistrationPayload,
  CreateOnboardingPayload,
  CreateRegistrationPayload,
  EventAvailability,
  EventRecord,
  EventWithConfig,
  OnboardingStatus,
  OnboardingSubmissionRecord,
  OrganizerAccount,
  RaceCategory,
  RacePassRecord,
  RegistrationRecord,
  ShirtSize,
  UpsertEventPayload
} from "./types";

const STORAGE_KEY = "genx_racereg_demo_v1";

interface DemoState {
  events: EventRecord[];
  categories: RaceCategory[];
  shirt_sizes: ShirtSize[];
  registrations: RegistrationRecord[];
  organizers: OrganizerAccount[];
  onboarding_submissions?: OnboardingSubmissionRecord[];
}

function makeUuid(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, "0");
  return `${prefix}-0000-4000-8000-${hex}`;
}

export function makeDemoGcashQrSvg(accountName: string, number: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 300" width="260" height="300">
  <rect width="260" height="300" rx="18" fill="#007DFE"/>
  <rect x="16" y="54" width="228" height="206" rx="14" fill="#FFFFFF"/>
  <text x="130" y="34" font-family="Arial,sans-serif" font-size="16" font-weight="700" fill="#FFFFFF" text-anchor="middle">GCash Direct Pay</text>
  <rect x="44" y="74" width="44" height="44" rx="6" fill="none" stroke="#04151E" stroke-width="6"/>
  <rect x="57" y="87" width="18" height="18" fill="#007DFE"/>
  <rect x="172" y="74" width="44" height="44" rx="6" fill="none" stroke="#04151E" stroke-width="6"/>
  <rect x="185" y="87" width="18" height="18" fill="#007DFE"/>
  <rect x="44" y="182" width="44" height="44" rx="6" fill="none" stroke="#04151E" stroke-width="6"/>
  <rect x="57" y="195" width="18" height="18" fill="#007DFE"/>
  <rect x="104" y="78" width="14" height="14" fill="#04151E"/>
  <rect x="128" y="78" width="14" height="28" fill="#04151E"/>
  <rect x="148" y="92" width="14" height="14" fill="#04151E"/>
  <rect x="98" y="114" width="24" height="14" fill="#04151E"/>
  <rect x="134" y="118" width="28" height="24" rx="4" fill="#007DFE"/>
  <rect x="44" y="136" width="28" height="14" fill="#04151E"/>
  <rect x="86" y="140" width="14" height="28" fill="#04151E"/>
  <rect x="114" y="152" width="28" height="14" fill="#04151E"/>
  <rect x="160" y="140" width="22" height="14" fill="#04151E"/>
  <rect x="196" y="136" width="20" height="28" fill="#04151E"/>
  <rect x="106" y="184" width="26" height="14" fill="#04151E"/>
  <rect x="144" y="180" width="16" height="28" fill="#04151E"/>
  <rect x="174" y="192" width="42" height="14" fill="#04151E"/>
  <rect x="112" y="212" width="38" height="14" fill="#04151E"/>
  <rect x="164" y="214" width="16" height="14" fill="#04151E"/>
  <text x="130" y="246" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#04151E" text-anchor="middle">${escapeXml(
    accountName
  )}</text>
  <text x="130" y="282" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#FFFFFF" text-anchor="middle">${escapeXml(
    number
  )}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeDemoReceiptSvg(opts: {
  recipient: string;
  amountPhp: number;
  refNo: string;
  sender: string;
  dateLabel: string;
}): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 520" width="360" height="520">
  <rect width="360" height="520" fill="#007DFE"/>
  <rect x="20" y="62" width="320" height="422" rx="18" fill="#FFFFFF"/>
  <circle cx="180" cy="62" r="28" fill="#16A34A" stroke="#FFFFFF" stroke-width="5"/>
  <path d="M168 62 l8 8 l16 -16" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="180" y="114" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#007DFE" text-anchor="middle">GCash Express Send Receipt</text>
  <text x="180" y="152" font-family="Arial,sans-serif" font-size="30" font-weight="800" fill="#04151E" text-anchor="middle">PHP ${opts.amountPhp.toLocaleString(
    "en-PH"
  )}.00</text>
  <line x1="42" y1="178" x2="318" y2="178" stroke="#E2E8F0" stroke-width="1.5"/>
  <text x="44" y="210" font-family="Arial,sans-serif" font-size="12" fill="#64748B">Sent to</text>
  <text x="316" y="210" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#04151E" text-anchor="end">${escapeXml(
    opts.recipient
  )}</text>
  <text x="44" y="246" font-family="Arial,sans-serif" font-size="12" fill="#64748B">Runner</text>
  <text x="316" y="246" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#04151E" text-anchor="end">${escapeXml(
    opts.sender
  )}</text>
  <text x="44" y="282" font-family="Arial,sans-serif" font-size="12" fill="#64748B">Source</text>
  <text x="316" y="282" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#04151E" text-anchor="end">GCash Wallet</text>
  <text x="44" y="318" font-family="Arial,sans-serif" font-size="12" fill="#64748B">Date &amp; Time</text>
  <text x="316" y="318" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#04151E" text-anchor="end">${escapeXml(
    opts.dateLabel
  )}</text>
  <rect x="42" y="346" width="276" height="58" rx="10" fill="#EFF6FF"/>
  <text x="180" y="368" font-family="Arial,sans-serif" font-size="11" fill="#005BC5" text-anchor="middle">Reference No.</text>
  <text x="180" y="392" font-family="Arial,sans-serif" font-size="16" font-weight="800" fill="#04151E" text-anchor="middle">${escapeXml(
    opts.refNo
  )}</text>
  <text x="180" y="454" font-family="Arial,sans-serif" font-size="11" fill="#64748B" text-anchor="middle">Demo Receipt Preview · GenX-Racereg</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function createInitialSeed(): DemoState {
  const now = Date.now();
  const daysFromNow = (days: number) =>
    new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
  const hoursAgo = (hours: number) =>
    new Date(now - hours * 60 * 60 * 1000).toISOString();

  const ev1Id = "11111111-1111-4111-8111-111111111101";
  const ev2Id = "22222222-2222-4222-8222-222222222202";

  const ev1Cats: RaceCategory[] = [
    {
      id: makeUuid("c1111111", 1),
      event_id: ev1Id,
      name: "3K Family Fun Run",
      distance_label: "3K",
      early_bird_fee_php: 550,
      regular_fee_php: 650,
      slot_cap: 120,
      bib_prefix: "3K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Hydration",
      sort_order: 1,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("c1111111", 2),
      event_id: ev1Id,
      name: "5K Ridge Breeze",
      distance_label: "5K",
      early_bird_fee_php: 750,
      regular_fee_php: 850,
      slot_cap: 200,
      bib_prefix: "5K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Loot Bag",
      sort_order: 2,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("c1111111", 3),
      event_id: ev1Id,
      name: "10K Taal Horizon",
      distance_label: "10K",
      early_bird_fee_php: 950,
      regular_fee_php: 1100,
      slot_cap: 150,
      bib_prefix: "10K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt",
      sort_order: 3,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("c1111111", 4),
      event_id: ev1Id,
      name: "21K Cavite Ridge Half",
      distance_label: "21K",
      early_bird_fee_php: 1350,
      regular_fee_php: 1550,
      slot_cap: 2,
      bib_prefix: "21K",
      inclusions: "Event Singlet, Race Bib, Finisher Medal, Finisher Shirt, Breakfast",
      sort_order: 4,
      created_at: hoursAgo(240)
    }
  ];

  const ev1Shirts: ShirtSize[] = [
    {
      id: makeUuid("s1111111", 1),
      event_id: ev1Id,
      size_code: "XS",
      size_label: "Extra Small (36\" chest)",
      stock_cap: 35,
      sort_order: 1,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("s1111111", 2),
      event_id: ev1Id,
      size_code: "S",
      size_label: "Small (38\" chest)",
      stock_cap: 85,
      sort_order: 2,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("s1111111", 3),
      event_id: ev1Id,
      size_code: "M",
      size_label: "Medium (40\" chest)",
      stock_cap: 150,
      sort_order: 3,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("s1111111", 4),
      event_id: ev1Id,
      size_code: "L",
      size_label: "Large (42\" chest)",
      stock_cap: 130,
      sort_order: 4,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("s1111111", 5),
      event_id: ev1Id,
      size_code: "XL",
      size_label: "Extra Large (44\" chest)",
      stock_cap: 70,
      sort_order: 5,
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("s1111111", 6),
      event_id: ev1Id,
      size_code: "2XL",
      size_label: "2X Large",
      stock_cap: 1,
      sort_order: 6,
      created_at: hoursAgo(240)
    }
  ];

  const ev2Cats: RaceCategory[] = [
    {
      id: makeUuid("c2222222", 1),
      event_id: ev2Id,
      name: "5K Sunset Shakeout",
      distance_label: "5K",
      early_bird_fee_php: 650,
      regular_fee_php: 750,
      slot_cap: 180,
      bib_prefix: "5K",
      inclusions: "Dri-Fit Singlet, Race Bib, Finisher Medal, Cold Towel",
      sort_order: 1,
      created_at: hoursAgo(200)
    },
    {
      id: makeUuid("c2222222", 2),
      event_id: ev2Id,
      name: "10K Bayfront Tempo",
      distance_label: "10K",
      early_bird_fee_php: 850,
      regular_fee_php: 990,
      slot_cap: 140,
      bib_prefix: "10K",
      inclusions: "Dri-Fit Singlet, Race Bib, Finisher Medal, Cold Towel",
      sort_order: 2,
      created_at: hoursAgo(200)
    }
  ];

  const ev2Shirts: ShirtSize[] = [
    {
      id: makeUuid("s2222222", 1),
      event_id: ev2Id,
      size_code: "XS",
      size_label: "Extra Small (36\" chest)",
      stock_cap: 30,
      sort_order: 1,
      created_at: hoursAgo(200)
    },
    {
      id: makeUuid("s2222222", 2),
      event_id: ev2Id,
      size_code: "S",
      size_label: "Small (38\" chest)",
      stock_cap: 80,
      sort_order: 2,
      created_at: hoursAgo(200)
    },
    {
      id: makeUuid("s2222222", 3),
      event_id: ev2Id,
      size_code: "M",
      size_label: "Medium (40\" chest)",
      stock_cap: 110,
      sort_order: 3,
      created_at: hoursAgo(200)
    },
    {
      id: makeUuid("s2222222", 4),
      event_id: ev2Id,
      size_code: "L",
      size_label: "Large (42\" chest)",
      stock_cap: 90,
      sort_order: 4,
      created_at: hoursAgo(200)
    },
    {
      id: makeUuid("s2222222", 5),
      event_id: ev2Id,
      size_code: "XL",
      size_label: "Extra Large (44\" chest)",
      stock_cap: 45,
      sort_order: 5,
      created_at: hoursAgo(200)
    }
  ];

  const events: EventRecord[] = [
    {
      id: ev1Id,
      slug: "tagaytay-ridge-sunrise-run",
      title: "Tagaytay Ridge Sunrise Run 2026",
      subtitle: "Cool pine-ridge charity fun run overlooking Taal Lake",
      description:
        "Join Cavite and South Luzon runners along Tagaytay Ridge for a crisp morning charity fun run supporting local youth athletics. Finisher medals, race bib, event singlet, and hydration stations included.",
      event_date: daysFromNow(42),
      gun_start_note:
        "Assembly 4:30 AM, Gun Start 5:15 AM (21K) / 5:45 AM (10K) / 6:00 AM (5K & 3K)",
      venue: "Tagaytay Picnic Grove Ridge Boulevard",
      city: "Tagaytay City, Cavite",
      organizer_name: "Cavite Road Runners Collective",
      organizer_contact: "facebook.com/GenXRunning · 0917 842 5190",
      poster_url: "/images/event-tagaytay-sunrise.jpg",
      gcash_account_name: "Juan Dela Cruz",
      gcash_number: "0917 842 5190",
      gcash_qr_url: makeDemoGcashQrSvg("Juan Dela Cruz", "0917 842 5190"),
      admin_fee_php: 20,
      early_bird_until: daysFromNow(18),
      waiver_text:
        "I hereby waive and release the event organizers, GEN-X RUNNING, sponsors, marshals, and local government partners from any liability for injury, illness, or property loss arising from my participation in Tagaytay Ridge Sunrise Run 2026. I confirm I am physically fit to complete my chosen distance and consent to processing of my registration details under RA 10173 (Philippine Data Privacy Act).",
      status: "published",
      platform_fee_paid_php: 40,
      created_by: makeUuid("a0000000", 1),
      created_at: hoursAgo(240),
      updated_at: hoursAgo(12)
    },
    {
      id: ev2Id,
      slug: "manila-bay-twilight-5k",
      title: "GEN-X Manila Bay Twilight 5K & 10K",
      subtitle: "Sunset coastal shakeout run with community pacer squads",
      description:
        "Beat the midday heat with a breezy sunset community run along Roxas Boulevard and SM By The Bay. Fast flat out-and-back course ideal for Cavite, Manila, and South Luzon running clubs.",
      event_date: daysFromNow(26),
      gun_start_note: "Assembly 4:45 PM, Gun Start 5:30 PM (10K) / 5:45 PM (5K)",
      venue: "SM By The Bay Sunset Grounds",
      city: "Pasay City, Metro Manila",
      organizer_name: "GEN-X RUNNING Crew",
      organizer_contact: "facebook.com/GenXRunning · 0918 552 1044",
      poster_url: "/images/event-manila-twilight.jpg",
      gcash_account_name: "Mike Angeles",
      gcash_number: "0918 552 1044",
      gcash_qr_url: makeDemoGcashQrSvg("Mike Angeles", "0918 552 1044"),
      admin_fee_php: 20,
      early_bird_until: daysFromNow(10),
      waiver_text:
        "I understand running carries physical risks and voluntarily assume responsibility for my safety during GEN-X Manila Bay Twilight 5K & 10K. I release the organizers, GEN-X RUNNING, pacers, and venue partners from liability and consent to event data processing under RA 10173.",
      status: "published",
      platform_fee_paid_php: 0,
      created_by: makeUuid("a0000000", 1),
      created_at: hoursAgo(200),
      updated_at: hoursAgo(6)
    }
  ];

  const registrations: RegistrationRecord[] = [
    {
      id: makeUuid("r1111111", 1),
      event_id: ev1Id,
      category_id: ev1Cats[3].id,
      shirt_size_id: ev1Shirts[5].id, // 2XL (consumes the 1 stock cap -> Sold out!)
      registration_code: "GENX-7K4M2P",
      bib_number: "21K-0001",
      full_name: "Marco Santos",
      email: "marco.santos@example.ph",
      phone: "0917 312 8841",
      gender: "Male",
      birthdate: "1993-04-12",
      club_name: "Imus Striders",
      emergency_contact_name: "Elena Santos",
      emergency_contact_phone: "0917 312 8840",
      pricing_tier: "early_bird",
      race_fee_php: 1350,
      admin_fee_php: 20,
      total_fee_php: 1370,
      gcash_ref_no: "GC9024481001",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 1370,
        refNo: "GC9024481001",
        sender: "Marco Santos",
        dateLabel: "Today, 8:14 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(72),
      status: "approved",
      rejection_reason: null,
      approved_at: hoursAgo(68),
      approved_by: makeUuid("a0000000", 2),
      kit_claimed: true,
      kit_claimed_at: hoursAgo(24),
      kit_claimed_by: makeUuid("a0000000", 2),
      created_at: hoursAgo(72),
      updated_at: hoursAgo(24)
    },
    {
      id: makeUuid("r1111111", 2),
      event_id: ev1Id,
      category_id: ev1Cats[3].id, // 21K slot 2 of 2 -> 21K Sold out!
      shirt_size_id: ev1Shirts[2].id,
      registration_code: "GENX-9P3R8V",
      bib_number: "21K-0002",
      full_name: "Camille Reyes",
      email: "camille.reyes@example.ph",
      phone: "0918 765 2290",
      gender: "Female",
      birthdate: "1996-08-21",
      club_name: "Dasma Road Club",
      emergency_contact_name: "Luis Reyes",
      emergency_contact_phone: "0918 765 2291",
      pricing_tier: "early_bird",
      race_fee_php: 1350,
      admin_fee_php: 20,
      total_fee_php: 1370,
      gcash_ref_no: "GC9024481002",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 1370,
        refNo: "GC9024481002",
        sender: "Camille Reyes",
        dateLabel: "Today, 9:05 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(56),
      status: "approved",
      rejection_reason: null,
      approved_at: hoursAgo(50),
      approved_by: makeUuid("a0000000", 2),
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(56),
      updated_at: hoursAgo(50)
    },
    {
      id: makeUuid("r1111111", 3),
      event_id: ev1Id,
      category_id: ev1Cats[2].id,
      shirt_size_id: ev1Shirts[3].id,
      registration_code: "GENX-4H8W6N",
      bib_number: "10K-0001",
      full_name: "Paolo Mendoza",
      email: "paolo.mendoza@example.ph",
      phone: "0927 409 1122",
      gender: "Male",
      birthdate: "1991-11-05",
      club_name: "Nuvali Tempo Crew",
      emergency_contact_name: "Grace Mendoza",
      emergency_contact_phone: "0927 409 1120",
      pricing_tier: "early_bird",
      race_fee_php: 950,
      admin_fee_php: 20,
      total_fee_php: 970,
      gcash_ref_no: "GC9024481003",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 970,
        refNo: "GC9024481003",
        sender: "Paolo Mendoza",
        dateLabel: "Yesterday, 6:40 PM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(44),
      status: "approved",
      rejection_reason: null,
      approved_at: hoursAgo(40),
      approved_by: makeUuid("a0000000", 2),
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(44),
      updated_at: hoursAgo(40)
    },
    {
      id: makeUuid("r1111111", 4),
      event_id: ev1Id,
      category_id: ev1Cats[1].id,
      shirt_size_id: ev1Shirts[1].id,
      registration_code: "GENX-2T5Y9C",
      bib_number: "5K-0001",
      full_name: "Bianca Villanueva",
      email: "bianca.v@example.ph",
      phone: "0915 883 4109",
      gender: "Female",
      birthdate: "1999-02-14",
      club_name: "Tagaytay Trail Blazers",
      emergency_contact_name: "Rosa Villanueva",
      emergency_contact_phone: "0915 883 4100",
      pricing_tier: "early_bird",
      race_fee_php: 750,
      admin_fee_php: 20,
      total_fee_php: 770,
      gcash_ref_no: "GC9024481004",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 770,
        refNo: "GC9024481004",
        sender: "Bianca Villanueva",
        dateLabel: "Yesterday, 4:15 PM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(38),
      status: "approved",
      rejection_reason: null,
      approved_at: hoursAgo(34),
      approved_by: makeUuid("a0000000", 2),
      kit_claimed: true,
      kit_claimed_at: hoursAgo(10),
      kit_claimed_by: makeUuid("a0000000", 2),
      created_at: hoursAgo(38),
      updated_at: hoursAgo(10)
    },
    {
      id: makeUuid("r1111111", 5),
      event_id: ev1Id,
      category_id: ev1Cats[2].id,
      shirt_size_id: ev1Shirts[3].id,
      registration_code: "GENX-6D9X3L",
      bib_number: null,
      full_name: "Jericho Bautista",
      email: "jericho.b@example.ph",
      phone: "0998 511 7201",
      gender: "Male",
      birthdate: "1995-06-19",
      club_name: "Cavite Pace Lab",
      emergency_contact_name: "Marites Bautista",
      emergency_contact_phone: "0998 511 7200",
      pricing_tier: "early_bird",
      race_fee_php: 950,
      admin_fee_php: 20,
      total_fee_php: 970,
      gcash_ref_no: "GC9024481120",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 970,
        refNo: "GC9024481120",
        sender: "Jericho Bautista",
        dateLabel: "Today, 10:22 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(8),
      status: "pending",
      rejection_reason: null,
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(8),
      updated_at: hoursAgo(8)
    },
    {
      id: makeUuid("r1111111", 6),
      event_id: ev1Id,
      category_id: ev1Cats[1].id,
      shirt_size_id: ev1Shirts[2].id,
      registration_code: "GENX-8B2N7Q",
      bib_number: null,
      full_name: "Denise Navarro",
      email: "denise.navarro@example.ph",
      phone: "0906 239 4418",
      gender: "Female",
      birthdate: "1997-09-30",
      club_name: "Alabang Runners",
      emergency_contact_name: "Carlo Navarro",
      emergency_contact_phone: "0906 239 4410",
      pricing_tier: "early_bird",
      race_fee_php: 750,
      admin_fee_php: 20,
      total_fee_php: 770,
      gcash_ref_no: "GC9024481120",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 770,
        refNo: "GC9024481120",
        sender: "Denise Navarro",
        dateLabel: "Today, 10:49 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(6),
      status: "pending",
      rejection_reason: null,
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(6),
      updated_at: hoursAgo(6)
    },
    {
      id: makeUuid("r1111111", 7),
      event_id: ev1Id,
      category_id: ev1Cats[0].id,
      shirt_size_id: ev1Shirts[0].id,
      registration_code: "GENX-3M6V5K",
      bib_number: null,
      full_name: "Raphael Soriano",
      email: "raphael.soriano@example.ph",
      phone: "0917 605 9012",
      gender: "Male",
      birthdate: "2001-01-17",
      club_name: "Bacoor Weekend Club",
      emergency_contact_name: "Lorna Soriano",
      emergency_contact_phone: "0917 605 9011",
      pricing_tier: "early_bird",
      race_fee_php: 550,
      admin_fee_php: 20,
      total_fee_php: 570,
      gcash_ref_no: "GC9024481099",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 570,
        refNo: "GC9024481099",
        sender: "Raphael Soriano",
        dateLabel: "Today, 11:18 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(3),
      status: "pending",
      rejection_reason: null,
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(3),
      updated_at: hoursAgo(3)
    },
    {
      id: makeUuid("r1111111", 8),
      event_id: ev1Id,
      category_id: ev1Cats[1].id,
      shirt_size_id: ev1Shirts[1].id,
      registration_code: "GENX-5Z7Q4R",
      bib_number: null,
      full_name: "Trisha Aquino",
      email: "trisha.aquino@example.ph",
      phone: "0920 884 1390",
      gender: "Female",
      birthdate: "1994-12-03",
      club_name: "",
      emergency_contact_name: "Noel Aquino",
      emergency_contact_phone: "0920 884 1391",
      pricing_tier: "early_bird",
      race_fee_php: 750,
      admin_fee_php: 20,
      total_fee_php: 770,
      gcash_ref_no: "GC9024480011",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Juan Dela Cruz",
        amountPhp: 770,
        refNo: "GC9024480011",
        sender: "Trisha Aquino",
        dateLabel: "2 days ago"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(48),
      status: "rejected",
      rejection_reason:
        "GCash reference number did not match organizer ledger. Please re-submit clear receipt.",
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(48),
      updated_at: hoursAgo(30)
    },
    {
      id: makeUuid("r2222222", 1),
      event_id: ev2Id,
      category_id: ev2Cats[1].id,
      shirt_size_id: ev2Shirts[2].id,
      registration_code: "GENX-8M4T2B",
      bib_number: "10K-0001",
      full_name: "Katrina Lim",
      email: "katrina.lim@example.ph",
      phone: "0917 440 7721",
      gender: "Female",
      birthdate: "1995-07-08",
      club_name: "BGC Track Club",
      emergency_contact_name: "Victor Lim",
      emergency_contact_phone: "0917 440 7720",
      pricing_tier: "early_bird",
      race_fee_php: 850,
      admin_fee_php: 20,
      total_fee_php: 870,
      gcash_ref_no: "GC7741092201",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Mike Angeles",
        amountPhp: 870,
        refNo: "GC7741092201",
        sender: "Katrina Lim",
        dateLabel: "Yesterday, 7:15 PM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(30),
      status: "approved",
      rejection_reason: null,
      approved_at: hoursAgo(26),
      approved_by: makeUuid("a0000000", 3),
      kit_claimed: true,
      kit_claimed_at: hoursAgo(5),
      kit_claimed_by: makeUuid("a0000000", 3),
      created_at: hoursAgo(30),
      updated_at: hoursAgo(5)
    },
    {
      id: makeUuid("r2222222", 2),
      event_id: ev2Id,
      category_id: ev2Cats[0].id,
      shirt_size_id: ev2Shirts[3].id,
      registration_code: "GENX-2W9K6H",
      bib_number: "5K-0001",
      full_name: "Miguel Torres",
      email: "miguel.torres@example.ph",
      phone: "0919 302 6514",
      gender: "Male",
      birthdate: "1990-03-25",
      club_name: "GEN-X RUNNING",
      emergency_contact_name: "Celine Torres",
      emergency_contact_phone: "0919 302 6515",
      pricing_tier: "early_bird",
      race_fee_php: 650,
      admin_fee_php: 20,
      total_fee_php: 670,
      gcash_ref_no: "GC7741092202",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Mike Angeles",
        amountPhp: 670,
        refNo: "GC7741092202",
        sender: "Miguel Torres",
        dateLabel: "Today, 9:40 AM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(18),
      status: "approved",
      rejection_reason: null,
      approved_at: hoursAgo(15),
      approved_by: makeUuid("a0000000", 3),
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(18),
      updated_at: hoursAgo(15)
    },
    {
      id: makeUuid("r2222222", 3),
      event_id: ev2Id,
      category_id: ev2Cats[0].id,
      shirt_size_id: ev2Shirts[1].id,
      registration_code: "GENX-5C7R3P",
      bib_number: null,
      full_name: "Alyssa Fernandez",
      email: "alyssa.f@example.ph",
      phone: "0917 812 3308",
      gender: "Female",
      birthdate: "1998-10-11",
      club_name: "Makati Morning Miles",
      emergency_contact_name: "Jeric Fernandez",
      emergency_contact_phone: "0917 812 3309",
      pricing_tier: "early_bird",
      race_fee_php: 650,
      admin_fee_php: 20,
      total_fee_php: 670,
      gcash_ref_no: "GC7741092290",
      receipt_url: makeDemoReceiptSvg({
        recipient: "Mike Angeles",
        amountPhp: 670,
        refNo: "GC7741092290",
        sender: "Alyssa Fernandez",
        dateLabel: "Today, 12:10 PM"
      }),
      waiver_accepted: true,
      waiver_accepted_at: hoursAgo(2),
      status: "pending",
      rejection_reason: null,
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: hoursAgo(2),
      updated_at: hoursAgo(2)
    }
  ];

  const organizers: OrganizerAccount[] = [
    {
      id: makeUuid("a0000000", 2),
      email: "organizer@caviterunners.ph",
      full_name: "Juan Dela Cruz (Cavite Organizers)",
      role: "organizer",
      event_ids: [ev1Id],
      created_at: hoursAgo(240)
    },
    {
      id: makeUuid("a0000000", 3),
      email: "crew@genxrunning.ph",
      full_name: "GEN-X Manila Crew",
      role: "organizer",
      event_ids: [ev2Id],
      created_at: hoursAgo(200)
    }
  ];

  return {
    events,
    categories: [...ev1Cats, ...ev2Cats],
    shirt_sizes: [...ev1Shirts, ...ev2Shirts],
    registrations,
    organizers
  };
}

function readDemoState(): DemoState {
  if (typeof window === "undefined") {
    return createInitialSeed();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeed();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as DemoState;
    if (!Array.isArray(parsed.events) || !Array.isArray(parsed.registrations)) {
      const seed = createInitialSeed();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createInitialSeed();
  }
}

function writeDemoState(state: DemoState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota warning in restricted environments
  }
}

export function resetDemoData(): void {
  const seed = createInitialSeed();
  writeDemoState(seed);
}

function attachEventConfig(state: DemoState, event: EventRecord): EventWithConfig {
  return {
    ...event,
    categories: state.categories
      .filter((c) => c.event_id === event.id)
      .sort((a, b) => a.sort_order - b.sort_order),
    shirt_sizes: state.shirt_sizes
      .filter((s) => s.event_id === event.id)
      .sort((a, b) => a.sort_order - b.sort_order)
  };
}

function hydrateRegistration(
  state: DemoState,
  reg: RegistrationRecord
): RegistrationRecord {
  const cat = state.categories.find((c) => c.id === reg.category_id);
  const shirt = state.shirt_sizes.find((s) => s.id === reg.shirt_size_id);
  return {
    ...reg,
    category_name: cat?.name ?? "Category",
    distance_label: cat?.distance_label ?? "",
    shirt_size_code: shirt?.size_code ?? "",
    shirt_size_label: shirt?.size_label ?? ""
  };
}

function toRacePass(
  state: DemoState,
  reg: RegistrationRecord
): RacePassRecord | null {
  const event = state.events.find((e) => e.id === reg.event_id);
  const cat = state.categories.find((c) => c.id === reg.category_id);
  const shirt = state.shirt_sizes.find((s) => s.id === reg.shirt_size_id);
  if (!event || !cat || !shirt) return null;

  return {
    id: reg.id,
    registration_code: reg.registration_code,
    event_slug: event.slug,
    event_title: event.title,
    event_date: event.event_date,
    gun_start_note: event.gun_start_note,
    venue: event.venue,
    city: event.city,
    organizer_name: event.organizer_name,
    organizer_contact: event.organizer_contact,
    category_name: cat.name,
    distance_label: cat.distance_label,
    shirt_size_code: shirt.size_code,
    shirt_size_label: shirt.size_label,
    bib_number: reg.bib_number,
    full_name: reg.full_name,
    email: reg.email,
    phone: reg.phone,
    pricing_tier: reg.pricing_tier,
    race_fee_php: reg.race_fee_php,
    admin_fee_php: reg.admin_fee_php,
    total_fee_php: reg.total_fee_php,
    gcash_ref_no: reg.gcash_ref_no,
    waiver_accepted_at: reg.waiver_accepted_at,
    status: reg.status,
    rejection_reason: reg.rejection_reason,
    kit_claimed: reg.kit_claimed,
    kit_claimed_at: reg.kit_claimed_at,
    created_at: reg.created_at
  };
}

export function demoListPublishedEvents(): EventWithConfig[] {
  const state = readDemoState();
  return state.events
    .filter((e) => e.status === "published" || e.status === "closed")
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
    .map((e) => attachEventConfig(state, e));
}

export function demoGetEventBySlug(slug: string): EventWithConfig | null {
  const state = readDemoState();
  const found = state.events.find((e) => e.slug === slug);
  return found ? attachEventConfig(state, found) : null;
}

export function demoGetEventAvailability(eventId: string): EventAvailability {
  const state = readDemoState();
  const activeRegs = state.registrations.filter(
    (r) =>
      r.event_id === eventId &&
      (r.status === "pending" || r.status === "approved")
  );

  const categories = state.categories
    .filter((c) => c.event_id === eventId)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => {
      const used = activeRegs.filter((r) => r.category_id === c.id).length;
      return {
        id: c.id,
        used_slots: used,
        remaining_slots: Math.max(0, c.slot_cap - used)
      };
    });

  const shirt_sizes = state.shirt_sizes
    .filter((s) => s.event_id === eventId)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((s) => {
      const used = activeRegs.filter((r) => r.shirt_size_id === s.id).length;
      return {
        id: s.id,
        used_stock: used,
        remaining_stock: Math.max(0, s.stock_cap - used)
      };
    });

  return { categories, shirt_sizes };
}

export function demoSubmitRegistration(
  payload: CreateRegistrationPayload
): RacePassRecord {
  if (!payload.waiver_accepted) {
    throw new Error("Digital waiver acceptance is required before registering.");
  }

  const state = readDemoState();
  const event = state.events.find((e) => e.id === payload.event_id);
  if (!event) {
    throw new Error("Race event not found.");
  }
  if (event.status !== "published") {
    throw new Error("Registration for this event is currently closed.");
  }

  const cat = state.categories.find(
    (c) => c.id === payload.category_id && c.event_id === event.id
  );
  if (!cat) {
    throw new Error("Selected race distance category is invalid.");
  }

  const shirt = state.shirt_sizes.find(
    (s) => s.id === payload.shirt_size_id && s.event_id === event.id
  );
  if (!shirt) {
    throw new Error("Selected singlet size is invalid.");
  }

  const availability = demoGetEventAvailability(event.id);
  const catAvail = availability.categories.find((c) => c.id === cat.id);
  if (!catAvail || catAvail.remaining_slots <= 0) {
    throw new Error("Selected race distance category is already sold out.");
  }

  const shirtAvail = availability.shirt_sizes.find((s) => s.id === shirt.id);
  if (!shirtAvail || shirtAvail.remaining_stock <= 0) {
    throw new Error(`Selected singlet size (${shirt.size_code}) is already sold out.`);
  }

  const { feePhp, tier } = getActiveCategoryPrice(cat, event.early_bird_until);
  const adminFee = event.admin_fee_php;
  const totalFee = feePhp + adminFee;
  const nowIso = new Date().toISOString();

  let code = generateRegistrationCode();
  while (state.registrations.some((r) => r.registration_code === code)) {
    code = generateRegistrationCode();
  }

  const newReg: RegistrationRecord = {
    id: crypto.randomUUID(),
    event_id: event.id,
    category_id: cat.id,
    shirt_size_id: shirt.id,
    registration_code: code,
    bib_number: null,
    full_name: payload.full_name.trim(),
    email: payload.email.trim(),
    phone: payload.phone.trim(),
    gender: payload.gender,
    birthdate: payload.birthdate,
    club_name: payload.club_name.trim(),
    emergency_contact_name: payload.emergency_contact_name.trim(),
    emergency_contact_phone: payload.emergency_contact_phone.trim(),
    pricing_tier: tier,
    race_fee_php: feePhp,
    admin_fee_php: adminFee,
    total_fee_php: totalFee,
    gcash_ref_no: payload.gcash_ref_no.trim(),
    receipt_url: payload.receipt_url,
    waiver_accepted: true,
    waiver_accepted_at: payload.waiver_accepted_at || nowIso,
    status: "pending",
    rejection_reason: null,
    approved_at: null,
    approved_by: null,
    kit_claimed: false,
    kit_claimed_at: null,
    kit_claimed_by: null,
    created_at: nowIso,
    updated_at: nowIso
  };

  state.registrations.unshift(newReg);
  writeDemoState(state);

  const pass = toRacePass(state, newReg);
  if (!pass) {
    throw new Error("Could not construct Race Pass.");
  }
  return pass;
}

export function demoLookupRacePasses(
  query: string,
  eventSlug?: string
): RacePassRecord[] {
  const q = query.trim();
  if (!q) return [];
  const state = readDemoState();
  const qUpper = q.toUpperCase();
  const qLower = q.toLowerCase();
  const qDigits = q.replace(/\D/g, "");

  const matched = state.registrations
    .filter((r) => {
      const event = state.events.find((e) => e.id === r.event_id);
      if (eventSlug && event?.slug !== eventSlug) return false;
      const phoneDigits = r.phone.replace(/\D/g, "");
      return (
        r.registration_code.toUpperCase() === qUpper ||
        r.email.toLowerCase() === qLower ||
        r.gcash_ref_no.toUpperCase() === qUpper ||
        (qDigits.length >= 7 && phoneDigits === qDigits)
      );
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return matched
    .map((r) => toRacePass(state, r))
    .filter((p): p is RacePassRecord => p !== null);
}

export function demoListAllEvents(): EventWithConfig[] {
  const state = readDemoState();
  return state.events
    .slice()
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
    .map((e) => attachEventConfig(state, e));
}

export function demoUpsertEventWithConfig(
  payload: UpsertEventPayload
): EventWithConfig {
  const state = readDemoState();
  const nowIso = new Date().toISOString();
  const slugConflict = state.events.find(
    (e) => e.slug === payload.slug && e.id !== payload.id
  );
  if (slugConflict) {
    throw new Error(`Slug "${payload.slug}" is already used by another event.`);
  }

  let eventId = payload.id;
  if (eventId) {
    const idx = state.events.findIndex((e) => e.id === eventId);
    if (idx === -1) {
      throw new Error("Event not found.");
    }
    state.events[idx] = {
      ...state.events[idx],
      slug: payload.slug,
      title: payload.title,
      subtitle: payload.subtitle,
      description: payload.description,
      event_date: payload.event_date,
      gun_start_note: payload.gun_start_note,
      venue: payload.venue,
      city: payload.city,
      organizer_name: payload.organizer_name,
      organizer_contact: payload.organizer_contact,
      poster_url: payload.poster_url,
      photo_links: cleanPhotoLinks(payload.photo_links),
      entitlement_images: (payload.entitlement_images ?? []).filter((item) =>
        item.image_url.trim()
      ),
      gcash_account_name: payload.gcash_account_name,
      gcash_number: payload.gcash_number,
      gcash_qr_url:
        payload.gcash_qr_url ||
        makeDemoGcashQrSvg(payload.gcash_account_name, payload.gcash_number),
      admin_fee_php: payload.admin_fee_php,
      referral_partner_name: (payload.referral_partner_name ?? "").trim(),
      referral_commission_php: Math.max(
        0,
        Number(payload.referral_commission_php) || 0
      ),
      shipping_enabled: Boolean(payload.shipping_enabled),
      shipping_fee_php: Math.max(0, Number(payload.shipping_fee_php) || 0),
      discount_enabled: Boolean(payload.discount_enabled),
      discount_percent: Math.min(
        100,
        Math.max(0, Number(payload.discount_percent ?? 20))
      ),
      bulk_promo_enabled: Boolean(payload.bulk_promo_enabled),
      bulk_promo_buy_count: Math.max(
        1,
        Math.floor(Number(payload.bulk_promo_buy_count ?? 10))
      ),
      early_bird_until: payload.early_bird_until,
      waiver_text: payload.waiver_text,
      refund_policy: (payload.refund_policy ?? "").trim(),
      event_type: payload.event_type === "virtual" ? "virtual" : "regular",
      finisher_shirt_enabled: payload.finisher_shirt_enabled !== false,
      finisher_shirt_stock: cleanStockMap(payload.finisher_shirt_stock),
      custom_apparel_items: cleanCustomApparelItems(payload.custom_apparel_items),
      status: payload.status,
      updated_at: nowIso
    };
  } else {
    eventId = crypto.randomUUID();
    const newEvent: EventRecord = {
      id: eventId,
      slug: payload.slug,
      title: payload.title,
      subtitle: payload.subtitle,
      description: payload.description,
      event_date: payload.event_date,
      gun_start_note: payload.gun_start_note,
      venue: payload.venue,
      city: payload.city,
      organizer_name: payload.organizer_name,
      organizer_contact: payload.organizer_contact,
      poster_url: payload.poster_url || "/images/event-tagaytay-sunrise.jpg",
      photo_links: cleanPhotoLinks(payload.photo_links),
      entitlement_images: (payload.entitlement_images ?? []).filter((item) =>
        item.image_url.trim()
      ),
      gcash_account_name: payload.gcash_account_name,
      gcash_number: payload.gcash_number,
      gcash_qr_url:
        payload.gcash_qr_url ||
        makeDemoGcashQrSvg(payload.gcash_account_name, payload.gcash_number),
      admin_fee_php: payload.admin_fee_php,
      referral_partner_name: (payload.referral_partner_name ?? "").trim(),
      referral_commission_php: Math.max(
        0,
        Number(payload.referral_commission_php) || 0
      ),
      shipping_enabled: Boolean(payload.shipping_enabled),
      shipping_fee_php: Math.max(0, Number(payload.shipping_fee_php) || 0),
      discount_enabled: Boolean(payload.discount_enabled),
      discount_percent: Math.min(
        100,
        Math.max(0, Number(payload.discount_percent ?? 20))
      ),
      bulk_promo_enabled: Boolean(payload.bulk_promo_enabled),
      bulk_promo_buy_count: Math.max(
        1,
        Math.floor(Number(payload.bulk_promo_buy_count ?? 10))
      ),
      early_bird_until: payload.early_bird_until,
      waiver_text: payload.waiver_text,
      refund_policy: (payload.refund_policy ?? "").trim(),
      event_type: payload.event_type === "virtual" ? "virtual" : "regular",
      finisher_shirt_enabled: payload.finisher_shirt_enabled !== false,
      finisher_shirt_stock: cleanStockMap(payload.finisher_shirt_stock),
      custom_apparel_items: cleanCustomApparelItems(payload.custom_apparel_items),
      status: payload.status,
      platform_fee_paid_php: 0,
      created_by: makeUuid("a0000000", 1),
      created_at: nowIso,
      updated_at: nowIso
    };
    state.events.push(newEvent);
  }

  const incomingCatIds = new Set(
    payload.categories.map((c) => c.id).filter(Boolean) as string[]
  );
  const removedCats = state.categories.filter(
    (c) => c.event_id === eventId && !incomingCatIds.has(c.id)
  );
  for (const rc of removedCats) {
    if (state.registrations.some((r) => r.category_id === rc.id)) {
      throw new Error(
        `Cannot remove category "${rc.name}" because runners are already registered in it.`
      );
    }
  }
  state.categories = state.categories.filter(
    (c) => c.event_id !== eventId || incomingCatIds.has(c.id)
  );
  payload.categories.forEach((c, idx) => {
    const existingIdx = c.id
      ? state.categories.findIndex((item) => item.id === c.id)
      : -1;
    if (existingIdx !== -1) {
      state.categories[existingIdx] = {
        ...state.categories[existingIdx],
        name: c.name,
        distance_label: c.distance_label,
        early_bird_fee_php: c.early_bird_fee_php,
        regular_fee_php: c.regular_fee_php,
        slot_cap: c.slot_cap,
        bib_prefix: c.bib_prefix,
        inclusions: c.inclusions,
        sort_order: idx + 1
      };
    } else {
      state.categories.push({
        id: crypto.randomUUID(),
        event_id: eventId as string,
        name: c.name,
        distance_label: c.distance_label,
        early_bird_fee_php: c.early_bird_fee_php,
        regular_fee_php: c.regular_fee_php,
        slot_cap: c.slot_cap,
        bib_prefix: c.bib_prefix,
        inclusions: c.inclusions,
        sort_order: idx + 1,
        created_at: nowIso
      });
    }
  });

  const incomingShirtIds = new Set(
    payload.shirt_sizes.map((s) => s.id).filter(Boolean) as string[]
  );
  const removedShirts = state.shirt_sizes.filter(
    (s) => s.event_id === eventId && !incomingShirtIds.has(s.id)
  );
  for (const rs of removedShirts) {
    if (state.registrations.some((r) => r.shirt_size_id === rs.id)) {
      throw new Error(
        `Cannot remove singlet size "${rs.size_code}" because runners already selected it.`
      );
    }
  }
  state.shirt_sizes = state.shirt_sizes.filter(
    (s) => s.event_id !== eventId || incomingShirtIds.has(s.id)
  );
  payload.shirt_sizes.forEach((s, idx) => {
    const existingIdx = s.id
      ? state.shirt_sizes.findIndex((item) => item.id === s.id)
      : -1;
    if (existingIdx !== -1) {
      state.shirt_sizes[existingIdx] = {
        ...state.shirt_sizes[existingIdx],
        size_code: s.size_code,
        size_label: s.size_label,
        stock_cap: s.stock_cap,
        sort_order: idx + 1
      };
    } else {
      state.shirt_sizes.push({
        id: crypto.randomUUID(),
        event_id: eventId as string,
        size_code: s.size_code,
        size_label: s.size_label,
        stock_cap: s.stock_cap,
        sort_order: idx + 1,
        created_at: nowIso
      });
    }
  });

  writeDemoState(state);
  const saved = state.events.find((e) => e.id === eventId);
  if (!saved) {
    throw new Error("Could not load saved event.");
  }
  return attachEventConfig(state, saved);
}

export function demoListEventRegistrations(
  eventId?: string
): RegistrationRecord[] {
  const state = readDemoState();
  return state.registrations
    .filter((r) => !eventId || r.event_id === eventId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => hydrateRegistration(state, r));
}

export function demoApproveRegistration(
  registrationId: string,
  bibNumber: string
): RegistrationRecord {
  const state = readDemoState();
  const idx = state.registrations.findIndex((r) => r.id === registrationId);
  if (idx === -1) throw new Error("Registration not found.");
  const nowIso = new Date().toISOString();
  state.registrations[idx] = {
    ...state.registrations[idx],
    status: "approved",
    bib_number: bibNumber.trim() || state.registrations[idx].bib_number,
    rejection_reason: null,
    approved_at: nowIso,
    updated_at: nowIso
  };
  writeDemoState(state);
  return hydrateRegistration(state, state.registrations[idx]);
}

export function demoRejectRegistration(
  registrationId: string,
  reason: string
): RegistrationRecord {
  const state = readDemoState();
  const idx = state.registrations.findIndex((r) => r.id === registrationId);
  if (idx === -1) throw new Error("Registration not found.");
  const nowIso = new Date().toISOString();
  state.registrations[idx] = {
    ...state.registrations[idx],
    status: "rejected",
    rejection_reason:
      reason.trim() || "GCash payment could not be verified.",
    approved_at: null,
    kit_claimed: false,
    kit_claimed_at: null,
    updated_at: nowIso
  };
  writeDemoState(state);
  return hydrateRegistration(state, state.registrations[idx]);
}

export function demoMarkKitClaimed(
  registrationId: string
): RegistrationRecord {
  const state = readDemoState();
  const idx = state.registrations.findIndex((r) => r.id === registrationId);
  if (idx === -1) throw new Error("Registration not found.");
  const existing = state.registrations[idx];
  if (existing.status !== "approved") {
    throw new Error("Only approved registrations can claim a race kit.");
  }
  const nowIso = new Date().toISOString();
  state.registrations[idx] = {
    ...existing,
    kit_claimed: true,
    kit_claimed_at: existing.kit_claimed_at || nowIso,
    updated_at: nowIso
  };
  writeDemoState(state);
  return hydrateRegistration(state, state.registrations[idx]);
}

export function demoUpdateEventPlatformFeePaid(
  eventId: string,
  paidPhp: number
): EventRecord {
  const state = readDemoState();
  const idx = state.events.findIndex((e) => e.id === eventId);
  if (idx === -1) throw new Error("Event not found.");
  state.events[idx] = {
    ...state.events[idx],
    platform_fee_paid_php: Math.max(0, Math.round(paidPhp)),
    updated_at: new Date().toISOString()
  };
  writeDemoState(state);
  return state.events[idx];
}

export function demoListOrganizers(): OrganizerAccount[] {
  const state = readDemoState();
  return state.organizers;
}

export function demoCreateOrganizerAccount(input: {
  full_name: string;
  email: string;
  event_ids: string[];
}): OrganizerAccount {
  const state = readDemoState();
  const emailLower = input.email.trim().toLowerCase();
  if (state.organizers.some((o) => o.email.toLowerCase() === emailLower)) {
    throw new Error(`Organizer account ${emailLower} already exists.`);
  }
  const created: OrganizerAccount = {
    id: crypto.randomUUID(),
    email: emailLower,
    full_name: input.full_name.trim(),
    role: "organizer",
    event_ids: input.event_ids,
    created_at: new Date().toISOString()
  };
  state.organizers.unshift(created);
  writeDemoState(state);
  return created;
}

export function demoUpdateOrganizerAssignments(
  userId: string,
  eventIds: string[]
): OrganizerAccount {
  const state = readDemoState();
  const idx = state.organizers.findIndex((o) => o.id === userId);
  if (idx === -1) throw new Error("Organizer not found.");
  state.organizers[idx] = {
    ...state.organizers[idx],
    event_ids: eventIds
  };
  writeDemoState(state);
  return state.organizers[idx];
}

export function demoDeleteOrganizerAccount(userId: string): void {
  const state = readDemoState();
  state.organizers = state.organizers.filter((o) => o.id !== userId);
  writeDemoState(state);
}

export function demoUpdateEventStatus(
  eventId: string,
  status: EventRecord["status"]
): void {
  const state = readDemoState();
  const idx = state.events.findIndex((e) => e.id === eventId);
  if (idx === -1) throw new Error("Event not found.");
  state.events[idx] = {
    ...state.events[idx],
    status,
    updated_at: new Date().toISOString()
  };
  writeDemoState(state);
}

export function demoSubmitGroupRegistration(
  payload: CreateGroupRegistrationPayload
): RacePassRecord[] {
  if (!payload.waiver_accepted) {
    throw new Error("Digital waiver acceptance is required before registering.");
  }
  if (!payload.runners.length) {
    throw new Error("At least one runner is required.");
  }

  const state = readDemoState();
  const event = state.events.find((e) => e.id === payload.event_id);
  if (!event) throw new Error("Race event not found.");
  if (event.status !== "published") {
    throw new Error("Registration for this event is currently closed.");
  }

  const claiming =
    payload.claiming_method === "shipping" && event.shipping_enabled
      ? "shipping"
      : "pickup";
  const shippingAddr =
    claiming === "shipping" ? payload.shipping_address.trim() : "";
  if (claiming === "shipping" && !shippingAddr) {
    throw new Error("Delivery address is required when shipping is selected.");
  }

  const avail = demoGetEventAvailability(event.id);
  const catReq = new Map<string, number>();
  const shirtReq = new Map<string, number>();
  for (const r of payload.runners) {
    catReq.set(r.category_id, (catReq.get(r.category_id) ?? 0) + 1);
    shirtReq.set(r.shirt_size_id, (shirtReq.get(r.shirt_size_id) ?? 0) + 1);
  }
  for (const [cid, cnt] of catReq.entries()) {
    const rem = avail.categories.find((c) => c.id === cid)?.remaining_slots ?? 0;
    if (cnt > rem) {
      const cat = state.categories.find((c) => c.id === cid);
      throw new Error(`Not enough slots remaining for ${cat?.name ?? "category"}.`);
    }
  }
  for (const [sid, cnt] of shirtReq.entries()) {
    const rem = avail.shirt_sizes.find((s) => s.id === sid)?.remaining_stock ?? 0;
    if (cnt > rem) {
      const s = state.shirt_sizes.find((sh) => sh.id === sid);
      throw new Error(`Not enough singlet stock remaining for size ${s?.size_code ?? ""}.`);
    }
  }

  const nowIso = new Date().toISOString();
  const early = isEarlyBirdActive(event.early_bird_until);
  const groupId =
    payload.runners.length > 1
      ? `GRP-${generateRegistrationCode().slice(5)}`
      : null;

  const calcs = payload.runners.map((r, idx) => {
    const cat = state.categories.find((c) => c.id === r.category_id)!;
    const baseFee = early ? cat.early_bird_fee_php : cat.regular_fee_php;
    const hasDiscount =
      Boolean(event.discount_enabled) &&
      r.discount_type !== "none";
    const discPct = event.discount_percent ?? 20;
    const discAmt = hasDiscount
      ? Math.round(baseFee * (discPct / 100) * 100) / 100
      : 0;
    const netRaceFee = Math.max(0, baseFee - discAmt);
    return { idx, netRaceFee, discAmt, promoFree: false };
  });

  const buyCount = event.bulk_promo_buy_count ?? 10;
  const freeSlots =
    event.bulk_promo_enabled && buyCount >= 1
      ? Math.floor(payload.runners.length / (buyCount + 1))
      : 0;
  if (freeSlots > 0) {
    const sorted = [...calcs].sort((a, b) => a.netRaceFee - b.netRaceFee || b.idx - a.idx);
    for (let i = 0; i < freeSlots; i += 1) {
      sorted[i].promoFree = true;
      sorted[i].netRaceFee = 0;
    }
  }

  const passes: RacePassRecord[] = [];
  payload.runners.forEach((r, idx) => {
    const cat = state.categories.find((c) => c.id === r.category_id)!;
    const shirt = state.shirt_sizes.find((s) => s.id === r.shirt_size_id)!;
    const calc = calcs[idx];
    const shipFee =
      claiming === "shipping" && idx === 0 ? event.shipping_fee_php ?? 0 : 0;
    const totalFee = calc.netRaceFee + event.admin_fee_php + shipFee;
    const code = generateRegistrationCode();

    const reg: RegistrationRecord = {
      id: crypto.randomUUID(),
      event_id: event.id,
      category_id: cat.id,
      shirt_size_id: shirt.id,
      registration_code: code,
      group_id: groupId,
      bib_number: null,
      full_name: r.full_name.trim(),
      email: r.email.trim().toLowerCase(),
      phone: r.phone.trim(),
      gender: r.gender,
      birthdate: r.birthdate,
      club_name: r.club_name.trim(),
      emergency_contact_name: r.emergency_contact_name.trim(),
      emergency_contact_phone: r.emergency_contact_phone.trim(),
      pricing_tier: early ? "early_bird" : "regular",
      race_fee_php: calc.netRaceFee,
      admin_fee_php: event.admin_fee_php,
      shipping_fee_php: shipFee,
      claiming_method: claiming,
      shipping_address: shippingAddr,
      discount_type: event.discount_enabled ? r.discount_type : "none",
      discount_id_number: r.discount_id_number.trim(),
      discount_id_url: r.discount_id_url.trim(),
      discount_amount_php: calc.discAmt,
      promo_free_slot: calc.promoFree,
      total_fee_php: totalFee,
      gcash_ref_no: payload.gcash_ref_no.trim(),
      receipt_url: payload.receipt_url,
      waiver_accepted: true,
      waiver_accepted_at: payload.waiver_accepted_at || nowIso,
      payment_confirmed_at: payload.payment_confirmed_at ?? null,
      finisher_shirt_size: (r.finisher_shirt_size ?? "").trim(),
      custom_item_selections: r.custom_item_selections ?? {},
      status: "pending",
      rejection_reason: null,
      approved_at: null,
      approved_by: null,
      kit_claimed: false,
      kit_claimed_at: null,
      kit_claimed_by: null,
      created_at: nowIso,
      updated_at: nowIso
    };
    state.registrations.unshift(reg);
    const pass = toRacePass(state, reg);
    if (pass) {
      passes.push(pass);
    }
  });

  writeDemoState(state);
  return passes;
}

export function demoDeleteEvent(eventId: string): void {
  const state = readDemoState();
  state.events = state.events.filter((e) => e.id !== eventId);
  state.categories = state.categories.filter((c) => c.event_id !== eventId);
  state.shirt_sizes = state.shirt_sizes.filter((s) => s.event_id !== eventId);
  state.registrations = state.registrations.filter(
    (r) => r.event_id !== eventId
  );
  state.organizers = state.organizers.map((o) => ({
    ...o,
    event_ids: o.event_ids.filter((id) => id !== eventId)
  }));
  writeDemoState(state);
}

export function demoSubmitOnboarding(payload: CreateOnboardingPayload): {
  eventId: string;
  slug: string;
  submission: OnboardingSubmissionRecord;
} {
  const baseSlug = slugify(payload.event_title) || `race-${Date.now()}`;
  const state = readDemoState();
  const slugTaken = state.events.some((e) => e.slug === baseSlug);
  const slug = slugTaken
    ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
    : baseSlug;

  const created = demoUpsertEventWithConfig({
    slug,
    title: payload.event_title.trim(),
    subtitle: payload.subtitle.trim(),
    description: payload.description.trim(),
    event_date: payload.event_date || new Date().toISOString(),
    gun_start_note: payload.gun_start_note.trim(),
    venue: payload.venue.trim(),
    city: payload.city.trim(),
    organizer_name: payload.organizer_name.trim(),
    organizer_contact: payload.organizer_contact.trim(),
    poster_url: payload.poster_url.trim() || "/images/event-tagaytay-sunrise.jpg",
    entitlement_images: payload.entitlement_images,
    gcash_account_name:
      payload.gcash_account_name.trim() || payload.organizer_name.trim(),
    gcash_number: payload.gcash_number.trim(),
    gcash_qr_url: payload.gcash_qr_url.trim(),
    admin_fee_php: 30,
    shipping_enabled: payload.shipping_enabled,
    shipping_fee_php: payload.shipping_fee_php,
    discount_enabled: payload.discount_enabled,
    discount_percent: payload.discount_percent,
    bulk_promo_enabled: payload.bulk_promo_enabled,
    bulk_promo_buy_count: payload.bulk_promo_buy_count,
    early_bird_until: payload.early_bird_until,
    waiver_text: payload.waiver_text,
    refund_policy: (payload.refund_policy ?? "").trim(),
    status: "draft",
    categories: payload.categories,
    shirt_sizes: payload.shirt_sizes
  });

  const nextState = readDemoState();
  const submission: OnboardingSubmissionRecord = {
    id: crypto.randomUUID(),
    event_id: created.id,
    organizer_name: payload.organizer_name.trim(),
    organizer_email: payload.organizer_email.trim().toLowerCase(),
    organizer_contact: payload.organizer_contact.trim(),
    organizer_messenger_url: payload.organizer_messenger_url.trim(),
    organizer_id_url: payload.organizer_id_url.trim(),
    event_title: payload.event_title.trim(),
    event_date: payload.event_date || null,
    venue: payload.venue.trim(),
    city: payload.city.trim(),
    request_promo_kit: payload.request_promo_kit,
    notes: payload.notes.trim(),
    poster_url: payload.poster_url.trim(),
    gcash_qr_url: payload.gcash_qr_url.trim(),
    entitlement_images: payload.entitlement_images,
    agreement_accepted: Boolean(payload.agreement_accepted),
    agreement_accepted_at: payload.agreement_accepted_at || null,
    status: "pending",
    created_at: new Date().toISOString()
  };

  nextState.onboarding_submissions = [
    submission,
    ...(nextState.onboarding_submissions ?? [])
  ];
  writeDemoState(nextState);
  return { eventId: created.id, slug, submission };
}

export function demoListOnboardingSubmissions(): OnboardingSubmissionRecord[] {
  const state = readDemoState();
  return state.onboarding_submissions ?? [];
}

export function demoUpdateOnboardingStatus(
  id: string,
  status: OnboardingStatus
): void {
  const state = readDemoState();
  state.onboarding_submissions = (state.onboarding_submissions ?? []).map(
    (item) => (item.id === id ? { ...item, status } : item)
  );
  writeDemoState(state);
}

export function demoDeleteOnboardingSubmission(id: string): void {
  const state = readDemoState();
  state.onboarding_submissions = (state.onboarding_submissions ?? []).filter(
    (item) => item.id !== id
  );
  writeDemoState(state);
}

