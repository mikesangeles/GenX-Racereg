import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function DELETE(req: Request) {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured. Running in Demo Mode." },
      { status: 503 }
    );
  }

  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is not set on the server. Add it in Vercel Project Settings to delete races."
      },
      { status: 503 }
    );
  }

  const { data: profile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json(
      { error: "Forbidden. Super Admin access required." },
      { status: 403 }
    );
  }

  const url = new URL(req.url);
  let eventId = (url.searchParams.get("event_id") ?? "").trim();
  if (!eventId) {
    try {
      const body = (await req.json()) as { event_id?: string };
      eventId = (body.event_id ?? "").trim();
    } catch {
      // Ignore empty body
    }
  }

  if (!eventId) {
    return NextResponse.json(
      { error: "event_id is required." },
      { status: 400 }
    );
  }

  const { error: delErr } = await adminClient
    .from("events")
    .delete()
    .eq("id", eventId);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, deleted_event_id: eventId });
}
