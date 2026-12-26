import { NextRequest, NextResponse } from "next/server";
import { loadCategoryTimers } from "@/lib/crew-timers";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Crew Scanner requires live Supabase configuration." },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    eventSlug?: string;
    pin?: string;
  } | null;

  const eventSlug = (body?.eventSlug ?? "").trim().toLowerCase();
  const pin = (body?.pin ?? "").trim();

  if (!eventSlug || !/^[0-9]{4,6}$/.test(pin)) {
    return NextResponse.json(
      { error: "Enter a valid event slug and 4 to 6 digit Crew PIN." },
      { status: 400 }
    );
  }

  const { data: event } = await admin
    .from("events")
    .select(
      "id, slug, title, event_date, venue, city, status, event_type, singlet_enabled, finisher_shirt_enabled"
    )
    .eq("slug", eventSlug)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (event.event_type === "virtual") {
    return NextResponse.json(
      {
        error:
          "Virtual Event — use Admin > Virtual Run tab to verify run proofs and track fulfillment."
      },
      { status: 403 }
    );
  }

  const { data: pinRow } = await admin
    .from("event_crew_pins")
    .select("pin_code")
    .eq("event_id", event.id)
    .maybeSingle();

  if (!pinRow || pinRow.pin_code !== pin) {
    return NextResponse.json(
      { error: "Invalid Crew PIN for this event." },
      { status: 401 }
    );
  }

  const [{ data: regs }, { data: shirts }, timerBundle] = await Promise.all([
    admin
      .from("registrations")
      .select("status, kit_claimed, shirt_size_id")
      .eq("event_id", event.id)
      .eq("status", "approved"),
    admin
      .from("shirt_sizes")
      .select("id, size_code, size_label, sort_order")
      .eq("event_id", event.id)
      .order("sort_order", { ascending: true }),
    loadCategoryTimers(admin, event.id)
  ]);

  const approvedRows = regs ?? [];
  const claimed = approvedRows.filter((r) => r.kit_claimed).length;

  const byShirtSize = (shirts ?? []).map((s) => {
    const matching = approvedRows.filter((r) => r.shirt_size_id === s.id);
    return {
      code: s.size_code,
      label: s.size_label,
      approved: matching.length,
      claimed: matching.filter((r) => r.kit_claimed).length
    };
  });

  return NextResponse.json({
    ok: true,
    event: {
      id: event.id,
      slug: event.slug,
      title: event.title,
      event_date: event.event_date,
      venue: event.venue,
      city: event.city,
      singlet_enabled: event.singlet_enabled !== false,
      finisher_shirt_enabled: event.finisher_shirt_enabled !== false
    },
    stats: {
      approved: approvedRows.length,
      claimed,
      byShirtSize
    },
    timers: timerBundle.timers,
    serverNow: timerBundle.serverNow
  });
}
