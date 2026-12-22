import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const eventSlug = (req.nextUrl.searchParams.get("eventSlug") ?? "")
    .trim()
    .toLowerCase();
  if (!eventSlug) {
    return NextResponse.json({ clubs: [] });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ clubs: [] });
  }

  const { data: event } = await admin
    .from("events")
    .select("id")
    .eq("slug", eventSlug)
    .in("status", ["published", "closed"])
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ clubs: [] });
  }

  const { data: regs } = await admin
    .from("registrations")
    .select("club_name")
    .eq("event_id", event.id)
    .neq("status", "rejected");

  const counts = new Map<string, { name: string; count: number }>();
  for (const r of regs ?? []) {
    const raw = (r.club_name ?? "").trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const prev = counts.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      counts.set(key, { name: raw, count: 1 });
    }
  }

  const clubs = Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return NextResponse.json({ clubs });
}
