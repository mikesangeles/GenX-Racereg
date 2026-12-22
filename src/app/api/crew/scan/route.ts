import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function loadStats(
  admin: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  eventId: string
) {
  const [{ data: regs }, { data: shirts }] = await Promise.all([
    admin
      .from("registrations")
      .select("status, kit_claimed, shirt_size_id")
      .eq("event_id", eventId)
      .eq("status", "approved"),
    admin
      .from("shirt_sizes")
      .select("id, size_code, size_label, sort_order")
      .eq("event_id", eventId)
      .order("sort_order", { ascending: true })
  ]);

  const approvedRows = regs ?? [];
  return {
    approved: approvedRows.length,
    claimed: approvedRows.filter((r) => r.kit_claimed).length,
    byShirtSize: (shirts ?? []).map((s) => {
      const matching = approvedRows.filter((r) => r.shirt_size_id === s.id);
      return {
        code: s.size_code,
        label: s.size_label,
        approved: matching.length,
        claimed: matching.filter((r) => r.kit_claimed).length
      };
    })
  };
}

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
    action?: "lookup" | "claim";
    query?: string;
    registrationId?: string;
  } | null;

  const eventSlug = (body?.eventSlug ?? "").trim().toLowerCase();
  const pin = (body?.pin ?? "").trim();
  const action = body?.action;

  if (!eventSlug || !/^[0-9]{4,6}$/.test(pin) || !action) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { data: event } = await admin
    .from("events")
    .select("id")
    .eq("slug", eventSlug)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const { data: pinRow } = await admin
    .from("event_crew_pins")
    .select("pin_code")
    .eq("event_id", event.id)
    .maybeSingle();

  if (!pinRow || pinRow.pin_code !== pin) {
    return NextResponse.json(
      { error: "Invalid or expired Crew PIN." },
      { status: 401 }
    );
  }

  const [{ data: categories }, { data: shirts }] = await Promise.all([
    admin.from("race_categories").select("id, name").eq("event_id", event.id),
    admin.from("shirt_sizes").select("id, size_code").eq("event_id", event.id)
  ]);

  const catMap = new Map((categories ?? []).map((c) => [c.id, c.name]));
  const shirtMap = new Map((shirts ?? []).map((s) => [s.id, s.size_code]));

  const toSafeRunner = (row: {
    id: string;
    full_name: string;
    registration_code: string;
    bib_number: string | null;
    category_id: string;
    shirt_size_id: string;
    status: string;
    kit_claimed: boolean;
    kit_claimed_at: string | null;
  }) => ({
    id: row.id,
    full_name: row.full_name,
    registration_code: row.registration_code,
    bib_number: row.bib_number,
    category_name: catMap.get(row.category_id) ?? "",
    shirt_size_code: shirtMap.get(row.shirt_size_id) ?? "",
    status: row.status,
    kit_claimed: row.kit_claimed,
    kit_claimed_at: row.kit_claimed_at
  });

  if (action === "claim") {
    const registrationId = (body?.registrationId ?? "").trim();
    if (!registrationId) {
      return NextResponse.json(
        { error: "registrationId is required." },
        { status: 400 }
      );
    }

    const { data: existing } = await admin
      .from("registrations")
      .select(
        "id, full_name, registration_code, bib_number, category_id, shirt_size_id, status, kit_claimed, kit_claimed_at"
      )
      .eq("id", registrationId)
      .eq("event_id", event.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Runner not found for this event." },
        { status: 404 }
      );
    }

    if (existing.status !== "approved") {
      return NextResponse.json(
        { error: "Only approved runners can claim a race kit." },
        { status: 409 }
      );
    }

    if (existing.kit_claimed) {
      const stats = await loadStats(admin, event.id);
      return NextResponse.json({
        ok: true,
        alreadyClaimed: true,
        runner: toSafeRunner(existing),
        stats
      });
    }

    const claimedAt = new Date().toISOString();
    const { data: updated, error: updateErr } = await admin
      .from("registrations")
      .update({ kit_claimed: true, kit_claimed_at: claimedAt })
      .eq("id", registrationId)
      .eq("event_id", event.id)
      .select(
        "id, full_name, registration_code, bib_number, category_id, shirt_size_id, status, kit_claimed, kit_claimed_at"
      )
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Could not mark kit claimed." },
        { status: 500 }
      );
    }

    const stats = await loadStats(admin, event.id);
    return NextResponse.json({
      ok: true,
      alreadyClaimed: false,
      runner: toSafeRunner(updated),
      stats
    });
  }

  // lookup
  const rawQuery = (body?.query ?? "").trim();
  if (!rawQuery) {
    return NextResponse.json(
      { error: "Enter a QR code, bib number, or runner name." },
      { status: 400 }
    );
  }

  const normalizedCode = rawQuery.toUpperCase();
  const { data: exactRows } = await admin
    .from("registrations")
    .select(
      "id, full_name, registration_code, bib_number, category_id, shirt_size_id, status, kit_claimed, kit_claimed_at"
    )
    .eq("event_id", event.id)
    .or(
      `registration_code.eq.${normalizedCode},bib_number.eq.${normalizedCode}`
    )
    .limit(5);

  if (exactRows && exactRows.length > 0) {
    const stats = await loadStats(admin, event.id);
    return NextResponse.json({
      ok: true,
      matches: exactRows.map(toSafeRunner),
      stats
    });
  }

  const safePattern = `%${rawQuery.replace(/[%_,]/g, "")}%`;
  const { data: nameRows } = await admin
    .from("registrations")
    .select(
      "id, full_name, registration_code, bib_number, category_id, shirt_size_id, status, kit_claimed, kit_claimed_at"
    )
    .eq("event_id", event.id)
    .ilike("full_name", safePattern)
    .limit(10);

  const stats = await loadStats(admin, event.id);
  return NextResponse.json({
    ok: true,
    matches: (nameRows ?? []).map(toSafeRunner),
    stats
  });
}
