import { NextRequest, NextResponse } from "next/server";
import { sendVirtualFreeConfirmationEmail } from "@/lib/email";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  SINGLE_CLUB_VALIDATION_MESSAGE,
  hasDisallowedMultiClubDelimiter
} from "@/lib/virtual";

export const dynamic = "force-dynamic";

function generateCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "GENX-";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

const SOFT_DUPLICATE_WARNING =
  "Looks like you may already be registered. Want to upgrade your distance or fix a typo? Message GEN-X RUNNING on Facebook so we can update your existing Race Pass instead of creating a duplicate. If you are registering a family member or teammate, you can continue.";

function normalizePhoneTail(raw: string): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function normalizeComparableName(raw: string): string {
  return String(raw ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isSimilarRunnerName(aRaw: string, bRaw: string): boolean {
  const a = normalizeComparableName(aRaw);
  const b = normalizeComparableName(bRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (shorter.length >= 4 && longer.includes(shorter)) return true;
  const ta = a.split(" ");
  const tb = b.split(" ");
  if (
    ta.length >= 2 &&
    tb.length >= 2 &&
    ta[0] === tb[0] &&
    ta[ta.length - 1] === tb[tb.length - 1]
  ) {
    return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    event_id?: string;
    category_id?: string;
    shirt_size_id?: string;
    full_name?: string;
    email?: string;
    phone?: string;
    gender?: string;
    birthdate?: string;
    club_name?: string;
    display_nickname?: string;
    leaderboard_visibility?: string;
    emergency_contact_name?: string;
    emergency_contact_phone?: string;
    medal_interest_waitlist?: boolean;
    waiver_accepted?: boolean;
    waiver_accepted_at?: string;
    allow_possible_duplicate?: boolean;
  } | null;

  if (!body?.event_id || !body?.category_id) {
    return NextResponse.json(
      { error: "Event and category are required." },
      { status: 400 }
    );
  }
  if (!body.waiver_accepted) {
    return NextResponse.json(
      { error: "Digital waiver acceptance is required." },
      { status: 400 }
    );
  }
  if (
    !body.full_name?.trim() ||
    !body.email?.trim() ||
    !body.phone?.trim() ||
    !body.birthdate?.trim()
  ) {
    return NextResponse.json(
      { error: "Name, email, mobile number, and birthdate are required." },
      { status: 400 }
    );
  }
  const trimmedEmail = body.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
    return NextResponse.json(
      { error: "Please enter a valid email address (e.g., name@gmail.com)." },
      { status: 400 }
    );
  }
  const trimmedClubName = (body.club_name || "").trim();
  if (hasDisallowedMultiClubDelimiter(trimmedClubName)) {
    return NextResponse.json(
      { error: SINGLE_CLUB_VALIDATION_MESSAGE },
      { status: 400 }
    );
  }

  const { data: event, error: evErr } = await admin
    .from("events")
    .select(
      "id, slug, title, status, event_type, allow_free_digital_tier, event_date, challenge_start_date, challenge_end_date, submission_grace_days, gun_start_note, venue, city, organizer_name, organizer_contact, ebib_template_url, ebib_layout, upgrade_preorder_open_at, upgrade_preorder_close_at, engraving_cutoff_at, medal_only_price_php, medal_shirt_price_php, shipping_rates_json, gcash_account_name, gcash_number, gcash_qr_url"
    )
    .eq("id", body.event_id)
    .maybeSingle();

  if (evErr || !event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  if (event.status !== "published") {
    return NextResponse.json(
      { error: "Registration for this event is currently closed." },
      { status: 409 }
    );
  }
  if (event.event_type !== "virtual" || event.allow_free_digital_tier === false) {
    return NextResponse.json(
      { error: "Free Digital entry is not enabled for this event." },
      { status: 400 }
    );
  }

  const { data: cat } = await admin
    .from("race_categories")
    .select("id, name, distance_label, bib_prefix, slot_cap")
    .eq("id", body.category_id)
    .eq("event_id", event.id)
    .maybeSingle();

  if (!cat) {
    return NextResponse.json(
      { error: "Selected category is invalid." },
      { status: 400 }
    );
  }

  const { count: usedSlots } = await admin
    .from("registrations")
    .select("id", { count: "exact", head: true })
    .eq("category_id", cat.id)
    .in("status", ["pending", "approved"]);

  if ((usedSlots ?? 0) >= cat.slot_cap) {
    return NextResponse.json(
      { error: `${cat.name} is already full.` },
      { status: 409 }
    );
  }

  const normalizedName = body.full_name.trim().replace(/\s+/g, " ").toLowerCase();
  const normalizedEmail = trimmedEmail;
  const normalizedBirthdate = body.birthdate.trim();
  const phoneDigits = body.phone.replace(/\D/g, "");
  const normalizedPhoneTail = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : "";

  // Prevent true duplicate entries (same normalized full_name + email OR birthdate OR phone).
  // Does NOT block on email or phone alone so couples/families can share contact info.
  const [{ data: byEmail }, { data: byBirthdate }, { data: byName }] =
    await Promise.all([
      admin
        .from("registrations")
        .select("id, full_name")
        .eq("event_id", event.id)
        .neq("status", "rejected")
        .ilike("email", normalizedEmail),
      admin
        .from("registrations")
        .select("id, full_name")
        .eq("event_id", event.id)
        .neq("status", "rejected")
        .eq("birthdate", normalizedBirthdate),
      normalizedPhoneTail
        ? admin
            .from("registrations")
            .select("id, full_name, phone")
            .eq("event_id", event.id)
            .neq("status", "rejected")
            .ilike("full_name", body.full_name.trim())
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string; phone: string }> })
    ]);

  const emailOrBirthdateMatch = [...(byEmail ?? []), ...(byBirthdate ?? [])].some(
    (row) =>
      String(row.full_name ?? "").trim().replace(/\s+/g, " ").toLowerCase() ===
      normalizedName
  );
  const phoneMatch =
    Boolean(normalizedPhoneTail) &&
    (byName ?? []).some((row) => {
      const existingDigits = String(row.phone ?? "").replace(/\D/g, "");
      const existingTail =
        existingDigits.length >= 10 ? existingDigits.slice(-10) : "";
      return (
        existingTail === normalizedPhoneTail &&
        String(row.full_name ?? "").trim().replace(/\s+/g, " ").toLowerCase() ===
          normalizedName
      );
    });
  if (emailOrBirthdateMatch || phoneMatch) {
    return NextResponse.json(
      {
        error:
          "You're already registered for this event! Check your email for your Race Pass link/code (or message us to update your distance or club) — no need to register again."
      },
      { status: 409 }
    );
  }

  // Non-blocking soft duplicate warning: fires when an approved registration for
  // the same event shares the email or normalized PH mobile tail (last 10 digits).
  // Returns zero PII so families/teammates sharing contact info can safely continue.
  if (!body.allow_possible_duplicate) {
    const { data: approvedContacts } = await admin
      .from("registrations")
      .select("full_name, email, phone, birthdate")
      .eq("event_id", event.id)
      .eq("status", "approved");

    let hasContactMatch = false;
    let strongMatch = false;
    for (const row of approvedContacts ?? []) {
      const existingEmail = String(row.email ?? "").trim().toLowerCase();
      const existingPhoneTail = normalizePhoneTail(String(row.phone ?? ""));
      const sameEmail = Boolean(normalizedEmail) && existingEmail === normalizedEmail;
      const samePhone =
        Boolean(normalizedPhoneTail) && existingPhoneTail === normalizedPhoneTail;
      if (!sameEmail && !samePhone) continue;

      hasContactMatch = true;
      const sameBirthdate =
        Boolean(normalizedBirthdate) &&
        String(row.birthdate ?? "").trim() === normalizedBirthdate;
      if (
        sameBirthdate ||
        isSimilarRunnerName(String(row.full_name ?? ""), body.full_name)
      ) {
        strongMatch = true;
        break;
      }
    }

    if (hasContactMatch) {
      return NextResponse.json({
        ok: false,
        possible_duplicate: true,
        strong_match: strongMatch,
        warning: SOFT_DUPLICATE_WARNING
      });
    }
  }

  let shirt: { id: string; size_code: string; size_label: string } | null =
    null;
  if (body.shirt_size_id) {
    const { data: foundShirt } = await admin
      .from("shirt_sizes")
      .select("id, size_code, size_label")
      .eq("id", body.shirt_size_id)
      .eq("event_id", event.id)
      .maybeSingle();
    shirt = foundShirt;
  }
  if (!shirt) {
    const { data: firstShirt } = await admin
      .from("shirt_sizes")
      .select("id, size_code, size_label")
      .eq("event_id", event.id)
      .order("sort_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    shirt = firstShirt;
  }
  if (!shirt) {
    const { data: createdShirt } = await admin
      .from("shirt_sizes")
      .insert({
        event_id: event.id,
        size_code: "N/A",
        size_label: "No Shirt (Digital / Medal Only)",
        stock_cap: Math.max(10000, cat.slot_cap),
        sort_order: 1
      })
      .select("id, size_code, size_label")
      .single();
    shirt = createdShirt;
  }

  if (!shirt) {
    return NextResponse.json(
      { error: "Could not assign shirt size placeholder." },
      { status: 400 }
    );
  }

  let regCode = generateCode();
  for (let i = 0; i < 15; i += 1) {
    const { data: exists } = await admin
      .from("registrations")
      .select("id")
      .eq("registration_code", regCode)
      .maybeSingle();
    if (!exists) break;
    regCode = generateCode();
  }

  // Auto-generate sequential e-bib (e.g. NY5K-001)
  const bibPrefix = (cat.bib_prefix || cat.distance_label || "RUN")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const { data: existingBibs } = await admin
    .from("registrations")
    .select("bib_number")
    .eq("event_id", event.id)
    .ilike("bib_number", `${bibPrefix}-%`);
  let maxBibNum = 0;
  for (const row of existingBibs ?? []) {
    if (!row.bib_number) continue;
    const parts = String(row.bib_number).split("-");
    const num = Number.parseInt(parts[parts.length - 1] ?? "", 10);
    if (!Number.isNaN(num) && num > maxBibNum) {
      maxBibNum = num;
    }
  }
  const eBibNumber = `${bibPrefix}-${String(maxBibNum + 1).padStart(3, "0")}`;

  const nowIso = new Date().toISOString();
  const { data: inserted, error: insErr } = await admin
    .from("registrations")
    .insert({
      event_id: event.id,
      category_id: cat.id,
      shirt_size_id: shirt.id,
      registration_code: regCode,
      bib_number: eBibNumber,
      full_name: body.full_name.trim(),
      email: body.email.trim().toLowerCase(),
      phone: body.phone.trim(),
      gender: (body.gender || "Prefer not to say").trim(),
      birthdate: body.birthdate.trim(),
      club_name: (body.club_name || "").trim(),
      display_nickname:
        String(body.display_nickname ?? "").trim().slice(0, 24) || null,
      leaderboard_visibility: (
        ["first_last_initial", "nickname", "full_name", "anonymous"].includes(
          String(body.leaderboard_visibility ?? "")
        )
          ? String(body.leaderboard_visibility)
          : "first_last_initial"
      ) as "first_last_initial" | "nickname" | "full_name" | "anonymous",
      emergency_contact_name: (body.emergency_contact_name || body.full_name).trim(),
      emergency_contact_phone: (body.emergency_contact_phone || body.phone).trim(),
      pricing_tier: "regular",
      race_fee_php: 0,
      admin_fee_php: 0,
      shipping_fee_php: 0,
      claiming_method: "pickup",
      shipping_address: "",
      discount_type: "none",
      discount_id_number: "",
      discount_id_url: "",
      discount_amount_php: 0,
      promo_free_slot: false,
      total_fee_php: 0,
      gcash_ref_no: "FREE-DIGITAL",
      receipt_url: "",
      waiver_accepted: true,
      waiver_accepted_at: body.waiver_accepted_at || nowIso,
      status: "approved",
      approved_at: nowIso,
      reward_tier: "digital_free",
      medal_interest_waitlist: Boolean(body.medal_interest_waitlist),
      fulfillment_status: "none"
    })
    .select("*")
    .single();

  if (insErr || !inserted) {
    return NextResponse.json(
      { error: insErr?.message || "Could not complete free registration." },
      { status: 400 }
    );
  }

  let emailSent = false;
  try {
    const emailRes = await sendVirtualFreeConfirmationEmail({
      toEmail: inserted.email,
      fullName: inserted.full_name,
      eventSlug: event.slug,
      eventTitle: event.title,
      organizerName: event.organizer_name,
      eventDate: event.event_date,
      challengeStartDate: event.challenge_start_date,
      challengeEndDate: event.challenge_end_date,
      submissionGraceDays: event.submission_grace_days,
      registrationCode: inserted.registration_code,
      bibNumber: inserted.bib_number || eBibNumber,
      categoryName: cat.name,
      distanceLabel: cat.distance_label,
      requestOrigin: req.nextUrl.origin
    });
    emailSent = Boolean(emailRes.sent);
  } catch (err) {
    console.error(
      "[GenX-Racereg] Free digital confirmation email failed:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  return NextResponse.json({
    ok: true,
    email_sent: emailSent,
    pass: {
      is_masked: false,
      id: inserted.id,
      registration_code: inserted.registration_code,
      event_slug: event.slug,
      event_title: event.title,
      event_type: "virtual",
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
      bib_number: inserted.bib_number,
      full_name: inserted.full_name,
      display_nickname: inserted.display_nickname ?? null,
      leaderboard_visibility:
        inserted.leaderboard_visibility ?? "first_last_initial",
      email: inserted.email,
      phone: inserted.phone,
      pricing_tier: inserted.pricing_tier,
      race_fee_php: 0,
      admin_fee_php: 0,
      shipping_fee_php: 0,
      total_fee_php: 0,
      gcash_ref_no: "FREE-DIGITAL",
      waiver_accepted_at: inserted.waiver_accepted_at,
      status: "approved",
      rejection_reason: null,
      kit_claimed: false,
      kit_claimed_at: null,
      reward_tier: "digital_free",
      medal_interest_waitlist: Boolean(inserted.medal_interest_waitlist),
      verified_km: 0,
      virtual_finisher_verified: false,
      fulfillment_status: "none",
      ebib_template_url: event.ebib_template_url ?? null,
      ebib_layout: event.ebib_layout ?? null,
      challenge_start_date: event.challenge_start_date ?? null,
      challenge_end_date: event.challenge_end_date ?? null,
      submission_grace_days: event.submission_grace_days ?? null,
      upgrade_preorder_open_at: event.upgrade_preorder_open_at ?? null,
      upgrade_preorder_close_at: event.upgrade_preorder_close_at ?? null,
      engraving_cutoff_at: event.engraving_cutoff_at ?? null,
      medal_only_price_php: event.medal_only_price_php ?? null,
      medal_shirt_price_php: event.medal_shirt_price_php ?? null,
      shipping_rates_json: event.shipping_rates_json ?? null,
      gcash_account_name: event.gcash_account_name ?? null,
      gcash_number: event.gcash_number ?? null,
      gcash_qr_url: event.gcash_qr_url ?? null,
      created_at: inserted.created_at
    }
  });
}
