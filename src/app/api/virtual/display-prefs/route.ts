import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { LeaderboardVisibility } from "@/lib/types";
import {
  CLUB_EDIT_LOCKED_MESSAGE,
  LOCKED_CLUB_EVENT_SLUGS
} from "@/lib/virtual";

export const dynamic = "force-dynamic";

const ALLOWED_VISIBILITIES = new Set<LeaderboardVisibility>([
  "first_last_initial",
  "nickname",
  "full_name",
  "anonymous"
]);

export async function PATCH(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    registration_code?: string;
    display_nickname?: string | null;
    leaderboard_visibility?: string;
    club_name?: unknown;
    clubName?: unknown;
    club?: unknown;
    team?: unknown;
  } | null;

  const regCode = String(body?.registration_code ?? "").trim().toUpperCase();
  if (!regCode || regCode.includes("•")) {
    return NextResponse.json(
      { error: "Exact registration code is required to update display preferences." },
      { status: 400 }
    );
  }

  const attemptedClubEdit =
    body !== null &&
    (body.club_name !== undefined ||
      body.clubName !== undefined ||
      body.club !== undefined ||
      body.team !== undefined);

  const rawNickname = String(body?.display_nickname ?? "").trim();
  const displayNickname = rawNickname ? rawNickname.slice(0, 24) : null;
  const rawVis = String(body?.leaderboard_visibility ?? "first_last_initial") as LeaderboardVisibility;
  const visibility: LeaderboardVisibility = ALLOWED_VISIBILITIES.has(rawVis)
    ? rawVis
    : "first_last_initial";

  const { data: existing, error: findErr } = await admin
    .from("registrations")
    .select("id, event_id")
    .ilike("registration_code", regCode)
    .maybeSingle();

  if (findErr || !existing) {
    return NextResponse.json(
      { error: "Registration not found." },
      { status: 404 }
    );
  }

  if (attemptedClubEdit) {
    const { data: eventRow } = await admin
      .from("events")
      .select("slug")
      .eq("id", existing.event_id)
      .maybeSingle();

    if (eventRow?.slug && LOCKED_CLUB_EVENT_SLUGS.has(eventRow.slug)) {
      return NextResponse.json(
        { error: CLUB_EDIT_LOCKED_MESSAGE },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { error: CLUB_EDIT_LOCKED_MESSAGE },
      { status: 403 }
    );
  }

  const { error: updErr } = await admin
    .from("registrations")
    .update({
      display_nickname: displayNickname,
      leaderboard_visibility: visibility
    })
    .eq("id", existing.id);

  if (updErr) {
    return NextResponse.json(
      { error: updErr.message || "Could not save display preferences." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    display_nickname: displayNickname,
    leaderboard_visibility: visibility
  });
}
