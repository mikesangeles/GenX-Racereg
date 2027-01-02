import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  FAST_PACE_THRESHOLD_SEC_PER_KM,
  isPastGraceWindow,
  parseHmsToSeconds
} from "@/lib/virtual";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const code = req.nextUrl.searchParams.get("code")?.trim().toUpperCase();
  if (!code || !code.startsWith("GENX-")) {
    return NextResponse.json(
      { error: "Exact registration code is required." },
      { status: 400 }
    );
  }

  const { data: reg } = await admin
    .from("registrations")
    .select("id, event_id, club_name, verified_km, virtual_finisher_verified")
    .eq("registration_code", code)
    .maybeSingle();

  if (!reg) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  const { data: logs, error } = await admin
    .from("virtual_run_logs")
    .select(
      "id, event_id, registration_id, run_date, distance_km, elapsed_seconds, source_app, activity_url, is_treadmill, proof_path, pace_seconds_per_km, flag_fast_pace, flag_duplicate, status, rejection_reason, reviewed_at, created_at"
    )
    .eq("registration_id", reg.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    club_name: String(reg.club_name ?? "").trim(),
    verified_km: Number(reg.verified_km ?? 0),
    virtual_finisher_verified: Boolean(reg.virtual_finisher_verified),
    logs: logs ?? []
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
    return NextResponse.json({ error: "Invalid form submission." }, { status: 400 });
  }

  const code = String(formData.get("registration_code") ?? "").trim().toUpperCase();
  const runDate = String(formData.get("run_date") ?? "").trim();
  const distanceKm = Number(formData.get("distance_km") ?? 0);
  const elapsedRaw = String(formData.get("elapsed_hms") ?? "").trim();
  const sourceApp = String(formData.get("source_app") ?? "Strava").trim() || "Strava";
  const activityUrl = String(formData.get("activity_url") ?? "").trim();
  const isTreadmill = String(formData.get("is_treadmill") ?? "false") === "true";
  const rawIntegrityAcceptedAt = String(
    formData.get("integrity_accepted_at") ?? ""
  ).trim();
  const parsedIntegrityMs = rawIntegrityAcceptedAt
    ? Date.parse(rawIntegrityAcceptedAt)
    : Number.NaN;
  const integrityAcceptedAt = !Number.isNaN(parsedIntegrityMs)
    ? new Date(parsedIntegrityMs).toISOString()
    : null;
  const proofFile = formData.get("proof") as File | null;

  if (!code) {
    return NextResponse.json(
      { error: "Registration code is required." },
      { status: 400 }
    );
  }
  if (!runDate) {
    return NextResponse.json({ error: "Run date is required." }, { status: 400 });
  }
  if (!Number.isFinite(distanceKm) || distanceKm <= 0 || distanceKm > 500) {
    return NextResponse.json(
      { error: "Enter a valid distance in km (greater than 0)." },
      { status: 400 }
    );
  }

  const elapsedSeconds = parseHmsToSeconds(elapsedRaw);
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
    return NextResponse.json(
      { error: "Enter a valid elapsed time (HH:MM:SS)." },
      { status: 400 }
    );
  }

  if (!proofFile || proofFile.size === 0) {
    return NextResponse.json(
      { error: "Please attach a proof screenshot (JPG, PNG, or WebP)." },
      { status: 400 }
    );
  }
  if (proofFile.size > 6 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Proof screenshot must be under 6 MB." },
      { status: 400 }
    );
  }

  const { data: reg } = await admin
    .from("registrations")
    .select("id, event_id, status, registration_code")
    .eq("registration_code", code)
    .maybeSingle();

  if (!reg) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  const { data: event } = await admin
    .from("events")
    .select("id, slug, event_type, challenge_start_date, challenge_end_date, submission_grace_days")
    .eq("id", reg.event_id)
    .maybeSingle();

  if (!event || event.event_type !== "virtual") {
    return NextResponse.json(
      { error: "Run log submissions are only enabled for virtual events." },
      { status: 400 }
    );
  }

  if (isPastGraceWindow(event.challenge_end_date, event.submission_grace_days)) {
    return NextResponse.json(
      { error: "The run submission grace window has closed." },
      { status: 409 }
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(runDate)) {
    return NextResponse.json(
      { error: "Run date must be in YYYY-MM-DD format." },
      { status: 400 }
    );
  }

  const toPhDate = (iso?: string | null): string | undefined => {
    if (!iso) return undefined;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return undefined;
    return new Date(ms).toLocaleDateString("en-CA", {
      timeZone: "Asia/Manila"
    });
  };
  const toPhLabel = (iso?: string | null): string | undefined => {
    if (!iso) return undefined;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return undefined;
    return new Date(ms).toLocaleDateString("en-US", {
      timeZone: "Asia/Manila",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  };
  const minRunDate = toPhDate(event.challenge_start_date);
  const maxRunDate = toPhDate(event.challenge_end_date);
  if (
    (minRunDate && runDate < minRunDate) ||
    (maxRunDate && runDate > maxRunDate)
  ) {
    const startLabel = toPhLabel(event.challenge_start_date);
    const endLabel = toPhLabel(event.challenge_end_date);
    const rangeText =
      startLabel && endLabel
        ? `${startLabel} – ${endLabel}`
        : startLabel
          ? `on or after ${startLabel}`
          : `on or before ${endLabel}`;
    return NextResponse.json(
      {
        error: `Run date must be within the challenge window (${rangeText}). Grace days are only for uploading proof of runs completed during the challenge.`
      },
      { status: 400 }
    );
  }

  // Upload screenshot privately to `virtual-proofs` bucket (never public)
  const ext = (proofFile.name.split(".").pop() || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const mime = (proofFile.type || "").toLowerCase();
  const isHeic =
    mime === "image/heic" ||
    mime === "image/heif" ||
    ext === "heic" ||
    ext === "heif";
  if (isHeic) {
    return NextResponse.json(
      {
        error:
          "HEIC/HEIF photos are not supported on all devices. Please attach a JPG, PNG, or WebP screenshot."
      },
      { status: 400 }
    );
  }

  const allowedMimes = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp"
  ]);
  const allowedExts = new Set(["jpg", "jpeg", "png", "webp"]);
  if (
    (mime && !allowedMimes.has(mime)) ||
    (!mime && !allowedExts.has(ext))
  ) {
    return NextResponse.json(
      { error: "Please attach a JPG, PNG, or WebP screenshot." },
      { status: 400 }
    );
  }

  const safeExt =
    mime === "image/png"
      ? "png"
      : mime === "image/webp"
        ? "webp"
        : mime === "image/jpeg" || mime === "image/jpg"
          ? "jpg"
          : allowedExts.has(ext)
            ? ext === "jpeg"
              ? "jpg"
              : ext
            : "jpg";
  const safeContentType =
    safeExt === "png"
      ? "image/png"
      : safeExt === "webp"
        ? "image/webp"
        : "image/jpeg";
  const objectPath = `proofs/${event.slug}/${reg.registration_code}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const buffer = Buffer.from(await proofFile.arrayBuffer());
  const { error: uploadErr } = await admin.storage
    .from("virtual-proofs")
    .upload(objectPath, buffer, {
      contentType: safeContentType,
      upsert: false
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: uploadErr.message || "Could not upload proof screenshot." },
      { status: 500 }
    );
  }

  // Anti-fraud flags (auto-set for admin review; do not hard-block)
  const paceSecPerKm = elapsedSeconds / distanceKm;
  const flagFastPace = paceSecPerKm < FAST_PACE_THRESHOLD_SEC_PER_KM;

  const roundedKm = Math.round(distanceKm * 100) / 100;
  const { data: dupRows } = await admin
    .from("virtual_run_logs")
    .select("id")
    .eq("registration_id", reg.id)
    .eq("run_date", runDate)
    .eq("distance_km", roundedKm)
    .eq("elapsed_seconds", elapsedSeconds)
    .limit(1);

  const flagDuplicate = (dupRows ?? []).length > 0;

  const insertPayload = {
    event_id: event.id,
    registration_id: reg.id,
    run_date: runDate,
    distance_km: roundedKm,
    elapsed_seconds: elapsedSeconds,
    source_app: sourceApp,
    activity_url: activityUrl,
    is_treadmill: isTreadmill,
    proof_path: objectPath,
    pace_seconds_per_km: Math.round(paceSecPerKm * 100) / 100,
    flag_fast_pace: flagFastPace,
    flag_duplicate: flagDuplicate,
    status: "pending" as const
  };

  let { data: created, error: insErr } = await admin
    .from("virtual_run_logs")
    .insert({
      ...insertPayload,
      integrity_accepted_at: integrityAcceptedAt ?? new Date().toISOString()
    })
    .select("*")
    .single();

  // Graceful fallback if the additive integrity_accepted_at migration has not run yet
  if (
    insErr &&
    /integrity_accepted_at/i.test(insErr.message || "")
  ) {
    const retry = await admin
      .from("virtual_run_logs")
      .insert(insertPayload)
      .select("*")
      .single();
    created = retry.data;
    insErr = retry.error;
  }

  if (insErr || !created) {
    return NextResponse.json(
      { error: insErr?.message || "Could not save run log." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    log: created
  });
}
