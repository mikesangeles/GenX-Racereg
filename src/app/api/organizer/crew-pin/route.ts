import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function authorizeEventManager(eventId: string) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();

  if (!supabase || !admin) {
    return {
      ok: false as const,
      status: 503,
      error: "Supabase is not configured. Running in Demo Mode."
    };
  }

  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, status: 401, error: "Unauthorized." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "super_admin") {
    const { data: link } = await supabase
      .from("event_organizers")
      .select("event_id")
      .eq("event_id", eventId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!link) {
      return {
        ok: false as const,
        status: 403,
        error: "Forbidden. You are not assigned to this event."
      };
    }
  }

  return { ok: true as const, admin };
}

export async function GET(req: NextRequest) {
  const eventId = req.nextUrl.searchParams.get("eventId")?.trim() ?? "";
  if (!eventId) {
    return NextResponse.json({ error: "eventId is required." }, { status: 400 });
  }

  const auth = await authorizeEventManager(eventId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.admin
    .from("event_crew_pins")
    .select("pin_code, updated_at")
    .eq("event_id", eventId)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    pinCode: data?.pin_code ?? "",
    updatedAt: data?.updated_at ?? null
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    eventId?: string;
    action?: "set" | "generate" | "clear";
    pinCode?: string;
  } | null;

  const eventId = body?.eventId?.trim() ?? "";
  if (!eventId || !body?.action) {
    return NextResponse.json(
      { error: "eventId and action are required." },
      { status: 400 }
    );
  }

  const auth = await authorizeEventManager(eventId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (body.action === "clear") {
    const { error } = await auth.admin
      .from("event_crew_pins")
      .delete()
      .eq("event_id", eventId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, pinCode: "", updatedAt: null });
  }

  let nextPin = "";
  if (body.action === "generate") {
    nextPin = String(Math.floor(100000 + Math.random() * 900000));
  } else {
    nextPin = (body.pinCode ?? "").trim();
    if (!/^[0-9]{4,6}$/.test(nextPin)) {
      return NextResponse.json(
        { error: "Crew PIN must be 4 to 6 digits." },
        { status: 400 }
      );
    }
  }

  const now = new Date().toISOString();
  const { error } = await auth.admin.from("event_crew_pins").upsert(
    {
      event_id: eventId,
      pin_code: nextPin,
      updated_at: now
    },
    { onConflict: "event_id" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, pinCode: nextPin, updatedAt: now });
}
