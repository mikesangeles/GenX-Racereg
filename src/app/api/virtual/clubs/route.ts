import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isPlaceholderClubName } from "@/lib/virtual";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug")?.trim() ?? "";
  if (!slug) {
    return NextResponse.json({ ok: true, clubs: [] });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ ok: true, clubs: [] });
  }

  const { data: event } = await admin
    .from("events")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ ok: true, clubs: [] });
  }

  const { data: regs } = await admin
    .from("registrations")
    .select("club_name")
    .eq("event_id", event.id)
    .neq("status", "rejected");

  const byKey = new Map<string, { label: string; count: number }>();
  for (const row of regs ?? []) {
    const raw = String(row.club_name ?? "").trim();
    if (isPlaceholderClubName(raw) || /[/,;|]/.test(raw)) continue;
    const key = raw.toLowerCase();
    const existing = byKey.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      byKey.set(key, { label: raw, count: 1 });
    }
  }

  const clubs = Array.from(byKey.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((c) => c.label);

  return NextResponse.json({ ok: true, clubs });
}
