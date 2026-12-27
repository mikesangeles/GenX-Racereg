import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatPublicRunnerName } from "@/lib/virtual";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug")?.trim() ?? "";
  if (!slug) {
    return NextResponse.json({ error: "slug is required" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({
      ok: true,
      total_verified_km: 0,
      total_runners: 0,
      recent_logs: []
    });
  }

  const { data: event } = await admin
    .from("events")
    .select("id, event_type")
    .eq("slug", slug)
    .maybeSingle();

  if (!event || event.event_type !== "virtual") {
    return NextResponse.json({
      ok: true,
      total_verified_km: 0,
      total_runners: 0,
      recent_logs: []
    });
  }

  const [{ data: regs }, { data: cats }, { data: logs }] = await Promise.all([
    admin
      .from("registrations")
      .select("id, category_id, full_name, display_nickname, leaderboard_visibility, verified_km")
      .eq("event_id", event.id)
      .eq("status", "approved"),
    admin
      .from("race_categories")
      .select("id, name, distance_label")
      .eq("event_id", event.id),
    admin
      .from("virtual_run_logs")
      .select("registration_id, distance_km, run_date, reviewed_at, created_at")
      .eq("event_id", event.id)
      .eq("status", "approved")
      .order("reviewed_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(5)
  ]);

  const regRows = regs ?? [];
  const totalRunners = regRows.length;
  const totalVerifiedKm =
    Math.round(
      regRows.reduce((sum, r) => sum + Number(r.verified_km ?? 0), 0) * 10
    ) / 10;

  const regMap = new Map(regRows.map((r) => [r.id, r]));
  const catMap = new Map((cats ?? []).map((c) => [c.id, c]));

  const recentLogs = (logs ?? [])
    .map((l) => {
      const r = regMap.get(l.registration_id);
      if (!r) return null;
      const c = catMap.get(r.category_id);
      return {
        display_name: formatPublicRunnerName(
          r.full_name,
          r.display_nickname,
          r.leaderboard_visibility
        ),
        distance_km: Math.round(Number(l.distance_km ?? 0) * 10) / 10,
        category_name: c?.name || c?.distance_label || "Virtual Run",
        run_date: l.run_date
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return NextResponse.json({
    ok: true,
    total_verified_km: totalVerifiedKm,
    total_runners: totalRunners,
    recent_logs: recentLogs
  });
}
