import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const SPOTLIGHT_BUCKET = "spotlight-cards";
const CONSENT_VERSION = "v1-2026-12";
const MAX_UPLOAD_BYTES = 500 * 1024; // 500 KB strict cap
const ALLOWED_MIME_TYPES = new Map<string, string>([
  ["image/webp", "webp"],
  ["image/jpeg", "jpg"]
]);

const MINOR_MESSAGE =
  "Spotlight submissions are disabled for participants under 18 without written parent/guardian consent.";

function isMinorByBirthdate(birthdate: string | null | undefined): boolean {
  if (!birthdate || !/^\d{4}-\d{2}-\d{2}/.test(birthdate)) {
    // Fail closed if birthdate is missing or unparseable
    return true;
  }
  const [birthY, birthM, birthD] = birthdate.slice(0, 10).split("-").map(Number);
  if (!birthY || !birthM || !birthD) return true;

  // Compare against current local date in Asia/Manila (UTC+8)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const nowY = Number(parts.find((p) => p.type === "year")?.value ?? 0);
  const nowM = Number(parts.find((p) => p.type === "month")?.value ?? 0);
  const nowD = Number(parts.find((p) => p.type === "day")?.value ?? 0);

  let age = nowY - birthY;
  if (nowM < birthM || (nowM === birthM && nowD < birthD)) {
    age -= 1;
  }
  return age < 18;
}

function sanitizeHandle(raw: string | null | undefined): string | null {
  const cleaned = String(raw ?? "").trim().slice(0, 60);
  return cleaned || null;
}

type SpotlightCardType = "sendoff" | "checkin";

function parseCardType(raw: string | null | undefined): SpotlightCardType {
  return String(raw ?? "").trim().toLowerCase() === "checkin"
    ? "checkin"
    : "sendoff";
}

export async function GET(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const regCode = (req.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  const cardType = parseCardType(req.nextUrl.searchParams.get("card_type"));
  if (!regCode || regCode.includes("•")) {
    return NextResponse.json(
      { error: "Exact registration code is required." },
      { status: 400 }
    );
  }

  const { data: reg, error: regErr } = await admin
    .from("registrations")
    .select("id, birthdate")
    .ilike("registration_code", regCode)
    .maybeSingle();

  if (regErr || !reg) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  const isMinor = isMinorByBirthdate(reg.birthdate);

  const { data: latest } = await admin
    .from("spotlight_submissions")
    .select(
      "id, card_type, status, social_handle, consent_version, consent_given_at, featured_at, revoked_at, storage_path"
    )
    .eq("registration_id", reg.id)
    .eq("card_type", cardType)
    .order("consent_given_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({
    ok: true,
    is_minor: isMinor,
    submission: latest
      ? {
          id: latest.id,
          card_type: latest.card_type,
          status: latest.status,
          social_handle: latest.social_handle,
          consent_version: latest.consent_version,
          consent_given_at: latest.consent_given_at,
          featured_at: latest.featured_at,
          revoked_at: latest.revoked_at,
          has_image: Boolean(latest.storage_path)
        }
      : null
  });
}

export async function POST(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Invalid form payload." }, { status: 400 });
  }

  const regCode = String(formData.get("registration_code") ?? "")
    .trim()
    .toUpperCase();
  const cardType = parseCardType(formData.get("card_type") as string | null);
  const consent = String(formData.get("consent") ?? "").trim().toLowerCase();
  const socialHandle = sanitizeHandle(
    formData.get("social_handle") as string | null
  );
  const file = formData.get("file");

  if (!regCode || regCode.includes("•")) {
    return NextResponse.json(
      { error: "Exact registration code is required." },
      { status: 400 }
    );
  }

  if (consent !== "true") {
    return NextResponse.json(
      { error: "Explicit consent checkbox is required before submitting." },
      { status: 400 }
    );
  }

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Card image file is required." },
      { status: 400 }
    );
  }

  const ext = ALLOWED_MIME_TYPES.get(file.type);
  if (!ext) {
    return NextResponse.json(
      { error: "Only WebP or JPEG card images are accepted." },
      { status: 415 }
    );
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Card image must be 500 KB or smaller." },
      { status: 413 }
    );
  }

  const { data: reg, error: regErr } = await admin
    .from("registrations")
    .select("id, event_id, birthdate")
    .ilike("registration_code", regCode)
    .maybeSingle();

  if (regErr || !reg) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  // Server-side minor (< 18) protection under RA 10173
  if (isMinorByBirthdate(reg.birthdate)) {
    return NextResponse.json({ error: MINOR_MESSAGE }, { status: 403 });
  }

  const { data: eventRow, error: eventErr } = await admin
    .from("events")
    .select("id, slug")
    .eq("id", reg.event_id)
    .maybeSingle();

  if (eventErr || !eventRow) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  // Delete any prior stored image for this runner's pending submissions of the SAME card_type (max 1 pending per runner per card_type)
  const { data: priorPending } = await admin
    .from("spotlight_submissions")
    .select("id, storage_path")
    .eq("registration_id", reg.id)
    .eq("card_type", cardType)
    .eq("status", "pending");

  const stalePaths = (priorPending ?? [])
    .map((row) => row.storage_path)
    .filter((p): p is string => Boolean(p));

  if (stalePaths.length > 0) {
    await admin.storage.from(SPOTLIGHT_BUCKET).remove(stalePaths);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const storagePath = `cards/${eventRow.slug}/${reg.id}-${cardType}-${Date.now()}.${ext}`;

  const { error: uploadErr } = await admin.storage
    .from(SPOTLIGHT_BUCKET)
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
      cacheControl: "300"
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: uploadErr.message || "Could not upload spotlight card." },
      { status: 500 }
    );
  }

  // Mark any earlier pending rows of this card_type revoked (audit trail preserved, image cleared)
  if ((priorPending ?? []).length > 0) {
    await admin
      .from("spotlight_submissions")
      .update({
        storage_path: null,
        status: "revoked",
        revoked_at: new Date().toISOString()
      })
      .eq("registration_id", reg.id)
      .eq("card_type", cardType)
      .eq("status", "pending");
  }

  // Store minimal audit record — NO email, phone, birthdate, address, or registration_code
  const { data: inserted, error: insertErr } = await admin
    .from("spotlight_submissions")
    .insert({
      event_id: eventRow.id,
      registration_id: reg.id,
      card_type: cardType,
      storage_path: storagePath,
      social_handle: socialHandle,
      consent_version: CONSENT_VERSION,
      consent_given_at: new Date().toISOString(),
      status: "pending"
    })
    .select(
      "id, card_type, status, social_handle, consent_version, consent_given_at, featured_at, revoked_at"
    )
    .single();

  if (insertErr || !inserted) {
    await admin.storage.from(SPOTLIGHT_BUCKET).remove([storagePath]);
    return NextResponse.json(
      { error: insertErr?.message || "Could not record spotlight consent." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    submission: {
      ...inserted,
      has_image: true
    }
  });
}

export async function DELETE(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    registration_code?: string;
    card_type?: string;
  } | null;

  const regCode = String(body?.registration_code ?? "").trim().toUpperCase();
  const cardType = parseCardType(body?.card_type);
  if (!regCode || regCode.includes("•")) {
    return NextResponse.json(
      { error: "Exact registration code is required." },
      { status: 400 }
    );
  }

  const { data: reg, error: regErr } = await admin
    .from("registrations")
    .select("id")
    .ilike("registration_code", regCode)
    .maybeSingle();

  if (regErr || !reg) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  const { data: rows } = await admin
    .from("spotlight_submissions")
    .select("id, storage_path, status")
    .eq("registration_id", reg.id)
    .eq("card_type", cardType)
    .neq("status", "revoked");

  const paths = (rows ?? [])
    .map((r) => r.storage_path)
    .filter((p): p is string => Boolean(p));

  if (paths.length > 0) {
    await admin.storage.from(SPOTLIGHT_BUCKET).remove(paths);
  }

  const nowIso = new Date().toISOString();
  const { error: updErr } = await admin
    .from("spotlight_submissions")
    .update({
      storage_path: null,
      status: "revoked",
      revoked_at: nowIso
    })
    .eq("registration_id", reg.id)
    .eq("card_type", cardType)
    .neq("status", "revoked");

  if (updErr) {
    return NextResponse.json(
      { error: updErr.message || "Could not withdraw spotlight consent." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    revoked_at: nowIso
  });
}
