import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  VirtualRunnerPublicDetail,
  VirtualRunnerPublicRun
} from "@/lib/types";
import {
  computeCurrentStreak,
  formatPublicRunnerName,
  isPlaceholderClubName,
  parseTargetKm
} from "@/lib/virtual";

export const dynamic = "force-dynamic";

/**
 * Strictly public-safe, read-only projection for the leaderboard runner detail modal.
 * Zero Supabase Storage calls. Never selects or returns email, phone, address,
 * birthdate, shirt size, registration_code, payment/kit/waitlist status,
 * proof URLs, activity links, rejected logs, rejection reasons, or admin notes.
 */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug")?.trim() ?? "";
  const bib = req.nextUrl.searchParams.get("bib")?.trim() ?? "";

  if (!slug || !bib) {
    return NextResponse.json(
      { error: "Event slug and bib number are required." },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Leaderboard details are unavailable." },
      { status: 503 }
    );
  }

  const { data: event } = await admin
    .from("events")
    .select("id, slug, event_type")
    .eq("slug", slug)
    .maybeSingle();

  if (!event || event.event_type !== "virtual") {
    return NextResponse.json(
      { error: "Virtual event not found." },
      { status: 404 }
    );
  }

  // Strictly allow-listed registration columns only (no PII / payment / code)
  const { data: reg } = await admin
    .from("registrations")
    .select(
      "id, bib_number, full_name, display_nickname, leaderboard_visibility, club_name, category_id, verified_km, virtual_finisher_verified"
    )
    .eq("event_id", event.id)
    .eq("status", "approved")
    .eq("bib_number", bib)
    .maybeSingle();

  if (!reg) {
    return NextResponse.json(
      { error: "Runner not found." },
      { status: 404 }
    );
  }

  const [{ data: cat }, { data: approvedLogs }] = await Promise.all([
    admin
      .from("race_categories")
      .select("name, distance_label")
      .eq("id", reg.category_id)
      .maybeSingle(),
    // Strictly date-only & distance-only approved logs (no timestamps, no links, no proofs)
    admin
      .from("virtual_run_logs")
      .select("run_date, distance_km")
      .eq("event_id", event.id)
      .eq("registration_id", reg.id)
      .eq("status", "approved")
      .order("run_date", { ascending: false })
      .order("created_at", { ascending: false })
  ]);

  const categoryName = String(cat?.name ?? "").trim();
  const distanceLabel = String(cat?.distance_label ?? categoryName).trim();
  const targetKm = Math.max(1, parseTargetKm(distanceLabel, categoryName));
  const verifiedKm = Math.round(Math.max(0, Number(reg.verified_km ?? 0)) * 100) / 100;
  const progressPct = Math.min(100, Math.round((verifiedKm / targetKm) * 1000) / 10);

  const safeLogs: VirtualRunnerPublicRun[] = (approvedLogs ?? [])
    .filter((l) => typeof l.run_date === "string" && l.run_date.length >= 10)
    .map((l) => ({
      run_date: l.run_date.slice(0, 10),
      distance_km: Math.round(Math.max(0, Number(l.distance_km ?? 0)) * 100) / 100
    }));

  const rawClub = String(reg.club_name ?? "").trim().replace(/\s+/g, " ");
  const clubName = rawClub && !isPlaceholderClubName(rawClub) ? rawClub : null;

  const displayName = formatPublicRunnerName(
    String(reg.full_name ?? ""),
    reg.display_nickname ?? null,
    reg.leaderboard_visibility ?? "first_last_initial"
  );

  const detail: VirtualRunnerPublicDetail = {
    bib_number: String(reg.bib_number ?? bib),
    display_name: displayName,
    club_name: clubName,
    category_name: categoryName,
    distance_label: distanceLabel,
    target_km: targetKm,
    verified_km: verifiedKm,
    progress_pct: progressPct,
    finisher_verified:
      Boolean(reg.virtual_finisher_verified) || verifiedKm >= targetKm,
    approved_run_count: safeLogs.length,
    current_streak: computeCurrentStreak(safeLogs.map((l) => l.run_date)),
    recent_runs: safeLogs.slice(0, 10)
  };

  return NextResponse.json(
    { ok: true, runner: detail },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=60"
      }
    }
  );
}
